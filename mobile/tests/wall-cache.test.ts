import assert from 'node:assert/strict';
import test from 'node:test';
import { createSessionSchema, toPublicSession, type PledgeRecord } from '@wallwishes/types';
import { createMemoryKeyValueStore } from '@/lib/storage-adapters';
import { createWallCache, detectNewPendingPledges } from '@/lib/wall-cache';

function makePledge(id: string, moderation_status: PledgeRecord['moderation_status']): PledgeRecord {
  return {
    id,
    session_id: 's1',
    name: `Signer ${id}`,
    organization: null,
    email: null,
    phone: null,
    message: null,
    review_text: null,
    rating: null,
    signature_svg: '<svg/>',
    signature_strokes: { width: 100, height: 50, viewBox: '0 0 100 50', paths: ['M 0 0 L 10 10'] },
    is_hidden: moderation_status !== 'approved',
    moderation_status,
    created_at: '2026-01-01T00:00:00Z',
  };
}

function makeSession(id: string, title = 'Cached Wall') {
  return toPublicSession({
    ...createSessionSchema.parse({ title }),
    id,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    archived_at: null,
    showcase_background: null,
  });
}

test('wallCache stores and loads session + pledges scoped per (baseUrl, sessionId)', async () => {
  const kv = createMemoryKeyValueStore();
  const cache = createWallCache(kv);

  const serverA = 'https://app.jczr.dev/wallwishes';
  const serverB = 'http://192.168.1.20:3000';

  const savedA = await cache.save(serverA, 'townhall', {
    session: makeSession('townhall', 'Prod Townhall'),
    pledges: [makePledge('p1', 'approved')],
    cachedAt: '2026-02-01T10:00:00Z',
  });
  await cache.save(serverB, 'townhall', {
    session: makeSession('townhall', 'Local Townhall'),
    pledges: [makePledge('p2', 'pending')],
    cachedAt: '2026-02-01T11:00:00Z',
  });

  assert.equal(savedA.cachedAt, '2026-02-01T10:00:00Z');
  const loadedA = await cache.load(serverA, 'townhall');
  const loadedB = await cache.load(serverB, 'townhall');
  assert.equal(loadedA?.session.title, 'Prod Townhall');
  assert.deepEqual(loadedA?.pledges.map((p) => p.id), ['p1']);
  assert.equal(loadedB?.session.title, 'Local Townhall');
  assert.deepEqual(loadedB?.pledges.map((p) => p.id), ['p2']);

  await cache.clearInstance(serverA);
  assert.equal(await cache.load(serverA, 'townhall'), null);
  assert.equal((await cache.load(serverB, 'townhall'))?.session.title, 'Local Townhall');
});

test('wallCache round-trips review text and rating', async () => {
  const cache = createWallCache(createMemoryKeyValueStore());
  const review = {
    ...makePledge('review-1', 'pending'),
    review_text: 'A thoughtful review',
    rating: 5,
    signature_strokes: { width: 100, height: 50, viewBox: '0 0 100 50', paths: [] },
  };

  await cache.save('https://example.test', 'reviews', {
    session: makeSession('reviews'),
    pledges: [review],
  });

  const loaded = await cache.load('https://example.test', 'reviews');
  assert.equal(loaded?.pledges[0]?.review_text, 'A thoughtful review');
  assert.equal(loaded?.pledges[0]?.rating, 5);
});

test('detectNewPendingPledges ignores initial load, known pending IDs, and non-pending pledges', () => {
  const p1Pending = makePledge('p1', 'pending');
  const p2Approved = makePledge('p2', 'approved');
  const p3Rejected = makePledge('p3', 'rejected');
  const p4PendingNew = makePledge('p4', 'pending');
  const p5ApprovedNew = makePledge('p5', 'approved');
  const p6RejectedNew = makePledge('p6', 'rejected');

  // Initial load returns []
  assert.deepEqual(
    detectNewPendingPledges(null, [p1Pending, p2Approved, p3Rejected]),
    []
  );

  // Subsequent update returns only newly arrived pending pledges
  const detected = detectNewPendingPledges(
    [p1Pending, p2Approved, p3Rejected],
    [p1Pending, p2Approved, p3Rejected, p4PendingNew, p5ApprovedNew, p6RejectedNew]
  );
  assert.deepEqual(
    detected.map((p) => p.id),
    ['p4']
  );

  // Update after empty initial snapshot ([]) detects new pending pledge
  const afterEmpty = detectNewPendingPledges([], [p4PendingNew, p5ApprovedNew]);
  assert.deepEqual(
    afterEmpty.map((p) => p.id),
    ['p4']
  );
});
