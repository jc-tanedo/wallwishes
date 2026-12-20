import assert from 'node:assert/strict';
import test from 'node:test';
import { createOrganizerClient } from '@/lib/organizer-client';

test('organizer requests carry the key in headers and preserve dirty settings', async () => {
  const calls: Array<{ path: string; init?: RequestInit }> = [];
  const client = createOrganizerClient('townhall', 'organizer-key', async (path, init) => {
    calls.push({ path, init });
    return Response.json({ session: { id: 'townhall' } });
  });

  await client.updateSession({ kiosk_config: { lock_enabled: true } });
  await client.export('poster-svg', { theme: 'dark' });
  await client.signature('pledge-1');
  assert.deepEqual(calls.map(({ path }) => path), [
    '/api/sessions/townhall',
    '/api/sessions/townhall/export?format=poster-svg&theme=dark',
    '/api/sessions/townhall/pledges/pledge-1/signature?format=svg',
  ]);
  assert.equal(new Headers(calls[0].init?.headers).get('x-admin-token'), 'organizer-key');
  assert.equal(new Headers(calls[1].init?.headers).get('x-admin-token'), 'organizer-key');
  assert.equal(new Headers(calls[2].init?.headers).get('x-admin-token'), 'organizer-key');
  assert.deepEqual(JSON.parse(calls[0].init?.body as string), { kiosk_config: { lock_enabled: true } });
});

test('organizers download reviews through the artwork route', async () => {
  const client = createOrganizerClient('wall', 'key', async (path, init) => {
    assert.equal(path, '/api/sessions/wall/pledges/entry/artwork?format=svg');
    assert.equal(new Headers(init?.headers).get('x-admin-token'), 'key');
    return new Response('<svg/>');
  });
  assert.equal((await client.artwork('entry')).filename, 'review-entry.svg');
});

test('permanent deletion requires the displayed session ID before sending a request', async () => {
  const calls: string[] = [];
  const client = createOrganizerClient('townhall', 'organizer-key', async (path, init) => {
    calls.push(`${init?.method} ${path}`);
    assert.equal(new Headers(init?.headers).get('x-wallwishes-confirm-session'), 'townhall');
    return Response.json({ deleted: true });
  });
  for (const typed of ['', ' ', 'town', 'townhall1', 'elsewhere']) {
    await assert.rejects(client.deleteSession(typed), /session ID/i);
  }
  assert.deepEqual(calls, []);
  await client.deleteSession(' TOWNHALL ');
  assert.deepEqual(calls, ['DELETE /api/sessions/townhall']);
});
