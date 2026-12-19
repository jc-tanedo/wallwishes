import assert from 'node:assert/strict';
import test from 'node:test';
import { createTestSessionCore } from '@/lib/session-core';
import { DEFAULT_KIOSK_CONFIG } from '@/lib/session-config';
import { DEFAULT_FIELDS_CONFIG, sessionBackupSchema } from '@/lib/types';

test('public Session reads redact the Kiosk PIN and organizer reads retain it', async (t) => {
  const core = await createTestSessionCore();
  t.after(() => core.close());
  const { session, adminToken } = await core.createSession({
    title: 'Town hall',
    kiosk_config: { ...DEFAULT_KIOSK_CONFIG, lock_enabled: true, unlock_pin: '1234' },
  });

  const publicSession = await core.public.getSession(session.id);
  assert.equal(publicSession?.kiosk_config.has_unlock_pin, true);
  assert.equal(Object.hasOwn(publicSession!.kiosk_config, 'unlock_pin'), false);
  assert.equal((await core.admin(session.id, { token: adminToken }).getSession())?.session.kiosk_config.unlock_pin, '1234');
  assert.equal(await core.admin(session.id, { token: 'wrong' }).getSession(), null);
});

test('submission type is fixed at creation and enforces review versus illustration payloads', async (t) => {
  const core = await createTestSessionCore();
  t.after(() => core.close());
  const illustration = await core.createSession({ title: 'Art wall' });
  const review = await core.createSession({ title: 'Review wall', submission_type: 'textarea', review_animation: 'kinetic', require_moderation: true, fields_config: { ...DEFAULT_FIELDS_CONFIG, message: { enabled: true, required: true, label: 'Private note' } } });
  assert.equal(illustration.session.submission_type, 'illustration');
  assert.equal(review.session.submission_type, 'textarea');
  assert.equal((await core.public.getSession(review.session.id))?.review_animation, 'kinetic');

  const oldStyle = await core.public.submitPledge(review.session.id, { name: 'Attendee', paths: ['M 10 10 L 50 50'] });
  assert.equal(oldStyle.status, 'invalid');
  assert.equal((await core.public.submitPledge(review.session.id, { review_text: 'A wonderful visit.', paths: [] })).status, 'invalid');
  const reviewResult = await core.public.submitPledge(review.session.id, {
    name: 'Attendee', review_text: '  A wonderful visit.  ', rating: 5, message: '  Keep this private  ', paths: [],
  });
  assert.equal(reviewResult.status, 'created');
  if (reviewResult.status === 'created') {
    assert.equal(reviewResult.pledge.review_text, 'A wonderful visit.');
    assert.equal(reviewResult.pledge.rating, 5);
    assert.equal(reviewResult.pledge.message, 'Keep this private');
    assert.equal(reviewResult.pledge.moderation_status, 'pending');
    assert.deepEqual(reviewResult.pledge.signature_strokes.paths, []);
    assert.deepEqual(await core.public.listPledges(review.session.id), []);
  }
  assert.equal((await core.public.submitPledge(review.session.id, { review_text: 'Test', paths: ['M 1 1 L 3 3'] })).status, 'invalid');
  assert.equal((await core.public.submitPledge(illustration.session.id, { name: 'Attendee', paths: ['M 10 10 L 50 50'] })).status, 'created');
  assert.equal((await core.admin(review.session.id, { token: review.adminToken }).updateSession({ title: 'Retitled' }))?.submission_type, 'textarea');
  const backup = await core.superAdmin.exportBackup(review.session.id);
  assert.equal(backup?.session.submission_type, 'textarea');
  const restored = await core.superAdmin.importBackup(backup!);
  const restoredPledges = await core.admin(restored.session.id, { token: restored.adminToken }).listPledges();
  assert.equal(restoredPledges?.[0].review_text, 'A wonderful visit.');
  assert.equal(restoredPledges?.[0].rating, 5);
  assert.equal(restoredPledges?.[0].message, 'Keep this private');
});

test('pending Pledges reach the organizer stream and become public on approval', async (t) => {
  const core = await createTestSessionCore();
  t.after(() => core.close());
  const { session, adminToken } = await core.createSession({ title: 'Town hall', require_moderation: true });
  const organizer = core.admin(session.id, { token: adminToken });
  const authorization = await organizer.authorize();
  assert.equal(authorization.status, 'allowed');
  assert.ok('streamCookie' in authorization && authorization.streamCookie);
  const publicEvents: unknown[] = [];
  const adminEvents: unknown[] = [];
  t.after(core.public.subscribe(session.id, (event) => publicEvents.push(event)));
  const stop = await core.subscribeAdmin(session.id, { cookie: authorization.streamCookie }, (event) => adminEvents.push(event));
  assert.equal(typeof stop, 'function');
  if (typeof stop === 'function') t.after(stop);
  assert.equal(await core.subscribeAdmin(session.id, { cookie: adminToken }, () => {}), 'denied');

  const result = await core.public.submitPledge(session.id, { name: 'Attendee', paths: ['M 10 10 L 50 50'] });
  assert.equal(result.status, 'created');
  if (result.status !== 'created') return;
  assert.equal(result.pledge.moderation_status, 'pending');
  assert.deepEqual(publicEvents, []);
  assert.equal(adminEvents.length, 1);
  assert.deepEqual(await core.public.listPledges(session.id), []);

  const approved = await organizer.updatePledge(result.pledge.id, { moderation_status: 'approved' });
  assert.equal(approved?.moderation_status, 'approved');
  assert.equal((await core.public.listPledges(session.id)).length, 1);
  assert.deepEqual(publicEvents.map((event) => (event as { type: string }).type), ['pledge:updated', 'pledge:spotlight']);
  await organizer.updatePledge(result.pledge.id, { is_hidden: true });
  assert.deepEqual(publicEvents.at(-1), { type: 'pledge:deleted', pledgeId: result.pledge.id });
  assert.deepEqual(await core.public.listPledges(session.id), []);

  await core.superAdmin.rotateOrganizerKey(session.id);
  assert.deepEqual(adminEvents.at(-1), { type: 'stream:revoked', reason: 'key-rotated' });
  assert.equal(await core.verifyStreamAccess(session.id, { cookie: authorization.streamCookie }), 'denied');
});

test('backup import preserves Pledge order, moderation, contact details, and Kiosk settings across batches', async (t) => {
  const core = await createTestSessionCore();
  t.after(() => core.close());
  const { session } = await core.createSession({
    title: 'Source',
    kiosk_config: { ...DEFAULT_KIOSK_CONFIG, lock_enabled: true, unlock_pin: '1357' },
  });
  const clean = (await core.superAdmin.exportBackup(session.id))!;
  const pledges = Array.from({ length: 201 }, (_, index) => ({
    name: `Signer ${index}`, organization: null, email: 'guest@example.test', phone: null, message: null,
    is_hidden: index > 0, moderation_status: index > 0 ? 'pending' as const : 'approved' as const,
    created_at: '2026-01-01T10:00:00Z', paths: ['M 10 10 L 50 50'],
  }));
  const imported = await core.superAdmin.importBackup({ ...clean, pledges });
  const restored = await core.superAdmin.exportBackup(imported.session.id);
  assert.notEqual(imported.session.id, session.id);
  assert.equal(restored?.session.kiosk_config.unlock_pin, '1357');
  assert.equal(restored?.pledges.length, 201);
  assert.deepEqual(restored?.pledges.map((pledge) => pledge.name), pledges.map((pledge) => pledge.name));
  assert.equal(restored?.pledges[200].email, 'guest@example.test');
  assert.deepEqual(await core.public.getSessionCounts(imported.session.id), { total: 201, visible: 1, hidden: 0, pending: 200 });
  assert.equal((await core.public.listPledges(imported.session.id))[0].name, 'Signer 0');
});

test('organizer changes retain unrelated settings and archived Sessions reject new Pledges', async (t) => {
  const core = await createTestSessionCore();
  t.after(() => core.close());
  const { session, adminToken } = await core.createSession({
    title: 'Event',
    kiosk_config: { ...DEFAULT_KIOSK_CONFIG, unlock_pin: '2468', lock_enabled: true },
  });
  const organizer = core.admin(session.id, { token: adminToken });
  assert.equal(await core.public.verifyKioskPin(session.id, '2468'), true);
  assert.equal(await core.public.verifyKioskPin(session.id, '0000'), false);
  assert.equal(await core.admin(session.id, { token: 'wrong' }).updateSession({ title: 'Wrong' }), null);
  const updated = await organizer.updateSession({ fields_config: { email: { enabled: true } }, kiosk_config: { attract_enabled: true } });
  assert.equal(updated?.fields_config.email.label, 'Email Address');
  assert.equal(updated?.kiosk_config.unlock_pin, '2468');
  assert.ok((await organizer.updateSession({ archived: true }))?.archived_at);
  assert.deepEqual(await core.public.submitPledge(session.id, { name: 'Attendee', paths: ['M 10 10 L 50 50'] }), { status: 'archived' });

  const events: unknown[] = [];
  t.after(core.public.subscribe(session.id, (event) => events.push(event)));
  assert.equal(await organizer.deleteSession(), true);
  assert.deepEqual(events, [{ type: 'session:deleted' }]);
  assert.equal(await core.public.getSession(session.id), null);
  assert.equal(await core.superAdmin.rotateOrganizerKey(session.id), null);
});

test('each Organizer Key rotation preserves settings and invalidates the previous key', async (t) => {
  const core = await createTestSessionCore();
  t.after(() => core.close());
  const original = await core.createSession({ title: 'Global Forum', floating_signatures: true });
  const first = (await core.superAdmin.rotateOrganizerKey(original.session.id))!;
  const second = (await core.superAdmin.rotateOrganizerKey(original.session.id))!;
  assert.match(first.adminToken, /^[0-9a-f]{32}$/);
  assert.match(second.adminToken, /^[0-9a-f]{32}$/);
  assert.notEqual(first.adminToken, second.adminToken);
  assert.equal(first.session.id, original.session.id);
  assert.equal(second.session.title, 'Global Forum');
  assert.equal(second.session.floating_signatures, true);
  assert.equal((await core.admin(second.session.id, { token: original.adminToken }).authorize()).status, 'denied');
  assert.equal((await core.admin(second.session.id, { token: first.adminToken }).authorize()).status, 'denied');
  assert.equal((await core.admin(second.session.id, { token: second.adminToken }).authorize()).status, 'allowed');
  assert.equal(Object.hasOwn(second.session, 'admin_token_hash'), false);
});

test('fields_config.name toggles visibility, defaults cleanly, enforces required validation, and survives unrelated partial updates', async (t) => {
  const core = await createTestSessionCore();
  t.after(() => core.close());
  const { session, adminToken } = await core.createSession({ title: 'Name Toggle Test' });
  const organizer = core.admin(session.id, { token: adminToken });

  assert.deepEqual(session.fields_config.name, {
    enabled: true,
    required: false,
    label: 'Full Name',
  });

  const disabled = await organizer.updateSession({
    fields_config: { name: { enabled: false } },
  });
  assert.equal(disabled?.fields_config.name.enabled, false);

  const strippedPledge = await core.public.submitPledge(session.id, {
    name: 'Should Be Stripped',
    paths: ['M 0 0 L 20 20'],
  });
  assert.equal(strippedPledge.status, 'created');
  if (strippedPledge.status === 'created') {
    assert.equal(strippedPledge.pledge.name, '');
  }

  const partialEmail = await organizer.updateSession({
    fields_config: { email: { enabled: true } },
  });
  assert.equal(partialEmail?.fields_config.name.enabled, false);
  assert.equal(partialEmail?.fields_config.email.enabled, true);

  await organizer.updateSession({
    fields_config: { name: { enabled: true, required: true, label: 'Guest Name' } },
  });
  assert.deepEqual(
    await core.public.submitPledge(session.id, { name: '', paths: ['M 0 0 L 20 20'] }),
    { status: 'invalid', error: 'Guest Name is required', issues: undefined }
  );
  assert.deepEqual(
    await core.public.submitPledge(session.id, { name: '   ', paths: ['M 0 0 L 20 20'] }),
    { status: 'invalid', error: 'Guest Name is required', issues: undefined }
  );

  const accepted = await core.public.submitPledge(session.id, {
    name: 'Ada',
    paths: ['M 0 0 L 20 20'],
  });
  assert.equal(accepted.status, 'created');
  if (accepted.status === 'created') {
    assert.equal(accepted.pledge.name, 'Ada');
  }
});

test('hidden reviewer names stay available to organizers alone across reads and live events', async (t) => {
  const core = await createTestSessionCore();
  t.after(() => core.close());
  const { session: { id }, adminToken } = await core.createSession({
    title: 'Anonymous reviews', submission_type: 'textarea', show_pledge_names: false,
  });
  const organizer = core.admin(id, { token: adminToken });
  const publicNames: string[] = [];
  const adminNames: string[] = [];
  t.after(core.public.subscribe(id, event => {
    if ('pledge' in event) publicNames.push(event.pledge.name);
  }));
  const stop = await core.subscribeAdmin(id, { token: adminToken }, event => {
    if ('pledge' in event) adminNames.push(event.pledge.name);
  });
  if (typeof stop === 'function') t.after(stop);
  const created = await core.public.submitPledge(id, { name: 'Kim', review_text: 'Brilliant!' });
  assert.equal(created.status, 'created');
  const pledgeId = created.pledge.id;
  await organizer.updatePledge(pledgeId, { name: 'Lee' });
  await organizer.spotlightPledge(pledgeId);
  assert.deepEqual(publicNames, ['', '', '']);
  assert.deepEqual(adminNames, ['Kim', 'Lee', 'Lee']);
  assert.equal(created.pledge.name, '');
  assert.equal((await core.public.listPledges(id))[0].name, '');
  assert.equal((await core.public.getVisiblePledge(id, pledgeId))?.name, '');
  const keepsake = await core.public.getKeepsake(id, pledgeId);
  assert.equal(keepsake.status, 'available');
  assert.equal(keepsake.pledge.name, '');
  assert.equal((await organizer.getPledge(pledgeId))?.name, 'Lee');
  await organizer.updateSession({ show_pledge_names: true });
  await organizer.spotlightPledge(pledgeId);
  assert.equal(publicNames.at(-1), 'Lee');
  assert.equal((await core.public.listPledges(id))[0].name, 'Lee');
});

test('review backups signal a new format even when empty, and old backups remain restorable', async (t) => {
  const core = await createTestSessionCore();
  t.after(() => core.close());
  for (const submission_type of ['illustration', 'textarea'] as const) {
    const { session } = await core.createSession({ title: 'Original', submission_type, review_animation: 'kinetic' });
    const backup = await core.superAdmin.exportBackup(session.id);
    assert.ok(backup);
    assert.equal(backup.version, submission_type === 'textarea' ? 2 : 1);
    for (const version of [1, backup.version]) {
      const parsed = sessionBackupSchema.parse({ ...backup, version });
      const restored = await core.superAdmin.importBackup(parsed);
      assert.equal(restored.session.submission_type, submission_type);
      assert.equal(restored.session.review_animation, 'kinetic');
    }
    if (submission_type === 'illustration') {
      assert.equal(sessionBackupSchema.safeParse({ ...backup, version: 2 }).success, false);
    }
  }
});
