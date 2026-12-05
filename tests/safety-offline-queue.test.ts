import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyPledgeSubmitOutcome,
  createMemoryQueueStorage,
  createOfflinePledgeQueue,
  type QueuedPledgePayload,
} from '@/lib/offline-queue';

function makePayload(name: string): QueuedPledgePayload {
  return {
    name,
    organization: 'Test Org',
    email: null,
    phone: null,
    message: null,
    paths: ['M 0 0 L 20 20'],
  };
}

describe('Offline kiosk pledge queue and sync resilience', () => {
  it('classifies HTTP outcomes cleanly into synced, retry, or permanent-failure', () => {
    assert.equal(classifyPledgeSubmitOutcome(200), 'synced');
    assert.equal(classifyPledgeSubmitOutcome(201), 'synced');

    assert.equal(classifyPledgeSubmitOutcome(null), 'retry');
    assert.equal(classifyPledgeSubmitOutcome(500), 'retry');
    assert.equal(classifyPledgeSubmitOutcome(503), 'retry');
    assert.equal(classifyPledgeSubmitOutcome(429), 'retry');

    assert.equal(classifyPledgeSubmitOutcome(400), 'permanent-failure');
    assert.equal(classifyPledgeSubmitOutcome(404), 'permanent-failure');
    assert.equal(classifyPledgeSubmitOutcome(409), 'permanent-failure');
    assert.equal(classifyPledgeSubmitOutcome(413), 'permanent-failure');
  });

  it('enqueues and syncs items in FIFO order per session', async () => {
    const storage = createMemoryQueueStorage();
    const queue = createOfflinePledgeQueue(storage);

    await queue.enqueue('sess-a', makePayload('First'));
    await new Promise((r) => setTimeout(r, 2));
    await queue.enqueue('sess-a', makePayload('Second'));
    await queue.enqueue('sess-b', makePayload('Other Session'));

    assert.equal((await queue.list('sess-a')).length, 2);
    assert.equal((await queue.list('sess-b')).length, 1);

    const delivered: string[] = [];
    const result = await queue.sync('sess-a', async (item) => {
      delivered.push(item.payload.name);
      return { outcome: 'synced' };
    });

    assert.deepEqual(delivered, ['First', 'Second']);
    assert.deepEqual(result, { synced: 2, dropped: 0, remaining: 0 });
    assert.equal((await queue.list('sess-a')).length, 0);
    assert.equal((await queue.list('sess-b')).length, 1);
  });

  it('keeps items on transient retry errors, increments attempts, and stops pass cleanly', async () => {
    const queue = createOfflinePledgeQueue(createMemoryQueueStorage());
    await queue.enqueue('sess-1', makePayload('P1'));
    await new Promise((r) => setTimeout(r, 2));
    await queue.enqueue('sess-1', makePayload('P2'));

    let calls = 0;
    const res1 = await queue.sync('sess-1', async () => {
      calls += 1;
      return { outcome: 'retry', error: 'Server temporarily unavailable' };
    });

    assert.equal(calls, 1, 'Stops sync pass on first transient failure to preserve order');
    assert.deepEqual(res1, { synced: 0, dropped: 0, remaining: 2 });

    const itemsAfterFail = await queue.list('sess-1');
    assert.equal(itemsAfterFail[0].attempts, 1);
    assert.equal(itemsAfterFail[0].lastError, 'Server temporarily unavailable');
    assert.equal(itemsAfterFail[1].attempts, 0);
  });

  it('drops permanent failures without blocking subsequent queued pledges', async () => {
    const queue = createOfflinePledgeQueue(createMemoryQueueStorage());
    await queue.enqueue('sess-1', makePayload('BadPledge'));
    await new Promise((r) => setTimeout(r, 2));
    await queue.enqueue('sess-1', makePayload('GoodPledge'));

    const res = await queue.sync('sess-1', async (item) => {
      if (item.payload.name === 'BadPledge') {
        return { outcome: 'permanent-failure', error: 'Invalid input' };
      }
      return { outcome: 'synced' };
    });

    assert.deepEqual(res, { synced: 1, dropped: 1, remaining: 0 });
    assert.equal((await queue.list('sess-1')).length, 0);
  });

  it('deduplicates concurrent sync calls for the same session', async () => {
    const queue = createOfflinePledgeQueue(createMemoryQueueStorage());
    await queue.enqueue('sess-1', makePayload('Solo'));

    let submitCount = 0;
    const submit = async () => {
      submitCount += 1;
      await new Promise((r) => setTimeout(r, 15));
      return { outcome: 'synced' as const };
    };

    const [r1, r2] = await Promise.all([
      queue.sync('sess-1', submit),
      queue.sync('sess-1', submit),
    ]);

    assert.equal(submitCount, 1);
    assert.deepEqual(r1, { synced: 1, dropped: 0, remaining: 0 });
    assert.deepEqual(r2, { synced: 1, dropped: 0, remaining: 0 });
  });
});
