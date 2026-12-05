import { EventEmitter } from 'node:events';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  PG_EVENTS_CHANNEL,
  createSessionEventBus,
  decodePgNotification,
  encodePgNotification,
} from '@/lib/events';
import {
  DEFAULT_ENGAGEMENT_CONFIG,
  DEFAULT_FIELDS_CONFIG,
  DEFAULT_KIOSK_CONFIG,
  toPublicPledge,
  type PledgePublic,
  type PledgeRecord,
  type SSEEventPayload,
  type SessionPublic,
} from '@/lib/types';

function makePledgeRecord(overrides?: Partial<PledgeRecord>): PledgeRecord {
  return {
    id: 'pledge-1',
    session_id: 'sess-1',
    name: 'Alex Rivera',
    organization: 'Civic Lab',
    email: 'alex@example.com',
    phone: '+1 555 0100',
    message: 'Count me in!',
    signature_svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><path d="M 0 0 L 20 20" fill="#111827" /></svg>',
    signature_strokes: {
      width: 200,
      height: 100,
      viewBox: '0 0 200 100',
      paths: ['M 0 0 L 20 20'],
    },
    is_hidden: false,
    moderation_status: 'approved',
    created_at: '2026-12-05T14:00:00.000Z',
    ...overrides,
  };
}

function makeSessionPublic(overrides?: Partial<SessionPublic>): SessionPublic {
  return {
    id: 'sess-1',
    title: 'Annual Summit',
    subtitle: 'Keynote',
    pledge_statement: 'Sign here',
    logo_data_url: null,
    seed_color: '#4A3B8C',
    default_theme: 'light',
    kiosk_reset_seconds: 5,
    grid_columns: 5,
    grid_rows: 3,
    page_interval_seconds: 10,
    spotlight_seconds: 5,
    floating_signatures: true,
    show_showcase_header: false,
    show_pledge_names: true,
    require_moderation: false,
    kiosk_config: { ...DEFAULT_KIOSK_CONFIG, has_unlock_pin: false },
    engagement_config: DEFAULT_ENGAGEMENT_CONFIG,
    showcase_background: null,
    fields_config: DEFAULT_FIELDS_CONFIG,
    created_at: '2026-12-05T10:00:00.000Z',
    updated_at: '2026-12-05T14:00:00.000Z',
    archived_at: null,
    ...overrides,
  };
}

class FakePgClient extends EventEmitter {
  public connected = false;
  public ended = false;
  public listenedChannels = new Set<string>();
  public queries: string[] = [];
  private readonly onEnd?: () => void;

  constructor(onEnd?: () => void) {
    super();
    this.onEnd = onEnd;
  }

  async connect() {
    this.connected = true;
  }

  async query(sql: string) {
    this.queries.push(sql);
    const match = sql.match(/^LISTEN\s+([a-zA-Z0-9_]+)/i);
    if (match) {
      this.listenedChannels.add(match[1]);
    }
    return { rows: [] };
  }

  async end() {
    if (this.ended) return;
    this.ended = true;
    this.connected = false;
    this.listenedChannels.clear();
    this.onEnd?.();
    this.emit('end');
  }
}

function createFakePgBroker() {
  const clients = new Set<FakePgClient>();
  let createdCount = 0;

  return {
    get createdCount() {
      return createdCount;
    },
    get activeCount() {
      return clients.size;
    },
    createClient() {
      createdCount += 1;
      const client = new FakePgClient(() => {
        clients.delete(client);
      });
      clients.add(client);
      return client;
    },
    async notify(channel: string, payload: string) {
      for (const client of clients) {
        if (client.listenedChannels.has(channel)) {
          queueMicrotask(() => {
            client.emit('notification', { channel, payload });
          });
        }
      }
    },
  };
}

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 20));

describe('PG LISTEN/NOTIFY SSE event bus', () => {
  it('encodes compact notifications under 500 bytes regardless of image/stroke payload sizes', () => {
    const hugeStroke = 'M 0 0 ' + 'L 10 10 '.repeat(70_000);
    const hugePledge = toPublicPledge(
      makePledgeRecord({
        signature_strokes: {
          width: 800,
          height: 320,
          viewBox: '0 0 800 320',
          paths: [hugeStroke],
        },
      })
    );
    const encodedPledge = encodePgNotification('node-a', 'sess-1', {
      type: 'pledge:created',
      pledge: hugePledge,
    });
    assert.ok(encodedPledge);
    assert.ok(Buffer.byteLength(encodedPledge, 'utf8') < 500);

    const hugeSession = makeSessionPublic({
      logo_data_url: 'data:image/png;base64,' + 'A'.repeat(500_000),
      showcase_background: {
        image_data_url: 'data:image/png;base64,' + 'B'.repeat(500_000),
        opacity: 40,
        x: 0,
        y: 0,
        rotation: 0,
        scale: 100,
        fit: 'cover',
      },
    });
    const encodedSession = encodePgNotification('node-a', 'sess-1', {
      type: 'session:updated',
      session: hugeSession,
    });
    assert.ok(encodedSession);
    assert.ok(Buffer.byteLength(encodedSession, 'utf8') < 500);

    assert.equal(
      encodePgNotification('node-a', 'sess-1', {
        type: 'connected',
        sessionId: 'sess-1',
        timestamp: '2026-12-05T14:00:00.000Z',
      }),
      null
    );
  });

  it('decodes valid notifications and rejects invalid JSON or incomplete envelopes', () => {
    const valid = encodePgNotification('node-a', 'sess-1', {
      type: 'pledge:deleted',
      pledgeId: 'p-42',
    });
    assert.deepEqual(decodePgNotification(valid!), {
      originId: 'node-a',
      sessionId: 'sess-1',
      type: 'pledge:deleted',
      pledgeId: 'p-42',
    });

    assert.equal(decodePgNotification('not-json'), null);
    assert.equal(decodePgNotification('{"type":"unknown"}'), null);
    assert.equal(decodePgNotification('{"originId":"a","sessionId":"s","type":"pledge:created"}'), null);
    assert.equal(decodePgNotification(undefined), null);
  });

  it('fans out events between two replicas, deduplicates origin echo, and strips PII on hydration', async () => {
    const broker = createFakePgBroker();
    const fullPledge = makePledgeRecord();
    const updatedPledge = makePledgeRecord({ is_hidden: true, name: 'Alex M. Rivera' });
    const sessionObj = makeSessionPublic({ title: 'Updated Summit' });
    let currentPledge: PledgeRecord = fullPledge;

    const busA = createSessionEventBus({
      originId: 'node-a',
      isPgConfigured: () => true,
      createListenerClient: () => broker.createClient(),
      sendNotify: (channel, payload) => broker.notify(channel, payload),
      fetchPledge: async () => currentPledge,
      fetchSession: async () => sessionObj,
    });

    const busB = createSessionEventBus({
      originId: 'node-b',
      isPgConfigured: () => true,
      createListenerClient: () => broker.createClient(),
      sendNotify: (channel, payload) => broker.notify(channel, payload),
      fetchPledge: async () => currentPledge,
      fetchSession: async () => sessionObj,
    });

    const receivedA: SSEEventPayload[] = [];
    const receivedB: SSEEventPayload[] = [];
    const unsubA = busA.subscribe('sess-1', (ev) => receivedA.push(ev));
    const unsubB = busB.subscribe('sess-1', (ev) => receivedB.push(ev));

    try {
      await flush();

      currentPledge = fullPledge;
      busA.publish('sess-1', { type: 'pledge:created', pledge: fullPledge as unknown as PledgePublic });
      await flush();

      currentPledge = updatedPledge;
      busA.publish('sess-1', { type: 'pledge:updated', pledge: updatedPledge as unknown as PledgePublic });
      await flush();

      busA.publish('sess-1', { type: 'pledge:spotlight', pledge: updatedPledge as unknown as PledgePublic });
      await flush();

      busA.publish('sess-1', { type: 'pledge:deleted', pledgeId: 'pledge-1' });
      busA.publish('sess-1', { type: 'session:updated', session: sessionObj });
      await flush();

      assert.equal(receivedA.length, 5, 'Origin replica must not duplicate its own notifications');
      assert.equal(receivedB.length, 5, 'Peer replica must receive all 5 events via PG LISTEN/NOTIFY');

      assert.deepEqual(
        receivedB.map((ev) => ev.type),
        ['pledge:created', 'pledge:updated', 'pledge:spotlight', 'pledge:deleted', 'session:updated']
      );

      for (const idx of [0, 1, 2]) {
        const pledgeEv = receivedB[idx] as { pledge: Record<string, unknown> };
        assert.equal('email' in pledgeEv.pledge, false);
        assert.equal('phone' in pledgeEv.pledge, false);
        assert.equal(pledgeEv.pledge.id, 'pledge-1');
      }

      assert.equal((receivedB[4] as { type: 'session:updated'; session: SessionPublic }).session.title, 'Updated Summit');
    } finally {
      unsubA();
      unsubB();
      await flush();
    }
  });

  it('skips hydration DB queries on replicas without subscribers for the target session', async () => {
    const broker = createFakePgBroker();
    let busBFetchCount = 0;

    const busA = createSessionEventBus({
      originId: 'node-a',
      isPgConfigured: () => true,
      createListenerClient: () => broker.createClient(),
      sendNotify: (channel, payload) => broker.notify(channel, payload),
      fetchPledge: async () => makePledgeRecord(),
      fetchSession: async () => makeSessionPublic(),
    });

    const busB = createSessionEventBus({
      originId: 'node-b',
      isPgConfigured: () => true,
      createListenerClient: () => broker.createClient(),
      sendNotify: (channel, payload) => broker.notify(channel, payload),
      fetchPledge: async () => {
        busBFetchCount += 1;
        return makePledgeRecord();
      },
      fetchSession: async () => makeSessionPublic(),
    });

    const unsubB = busB.subscribe('sess-1', () => {});
    try {
      await flush();
      busA.publish('sess-no-viewers', {
        type: 'pledge:created',
        pledge: toPublicPledge(makePledgeRecord({ session_id: 'sess-no-viewers' })),
      });
      await flush();

      assert.equal(busBFetchCount, 0);
    } finally {
      unsubB();
      await flush();
    }
  });

  it('manages lazy listener lifecycle, idle teardown, and malformed NOTIFY resilience', async () => {
    const clients: FakePgClient[] = [];
    const bus = createSessionEventBus({
      originId: 'node-a',
      isPgConfigured: () => true,
      createListenerClient: () => {
        const c = new FakePgClient();
        clients.push(c);
        return c;
      },
      sendNotify: async () => {},
      fetchPledge: async () => makePledgeRecord(),
      fetchSession: async () => makeSessionPublic(),
    });

    assert.equal(clients.length, 0, 'Should not connect listener before first subscriber');

    const received: SSEEventPayload[] = [];
    const unsub1 = bus.subscribe('sess-1', (ev) => received.push(ev));
    const unsub2 = bus.subscribe('sess-1', () => {});
    await flush();

    assert.equal(clients.length, 1);
    assert.equal(clients[0].connected, true);
    assert.equal(clients[0].listenedChannels.has(PG_EVENTS_CHANNEL), true);

    // Emit malformed payloads directly to PG listener
    clients[0].emit('notification', { channel: PG_EVENTS_CHANNEL, payload: 'not-json' });
    clients[0].emit('notification', { channel: PG_EVENTS_CHANNEL, payload: '{"type":"unknown"}' });
    clients[0].emit('notification', {
      channel: PG_EVENTS_CHANNEL,
      payload: JSON.stringify({
        originId: 'node-remote',
        sessionId: 'sess-1',
        type: 'pledge:deleted',
        pledgeId: 'p-9',
      }),
    });
    await flush();
    assert.deepEqual(received, [{ type: 'pledge:deleted', pledgeId: 'p-9' }]);

    unsub1();
    await flush();
    assert.equal(clients[0].ended, false, 'Still has second subscriber');

    unsub2();
    await flush();
    assert.equal(clients[0].ended, true, 'Closes PG listener when last subscriber leaves');

    const unsub3 = bus.subscribe('sess-1', () => {});
    await flush();
    assert.equal(clients.length, 2, 'Opens a new PG listener when subscribed again');
    unsub3();
    await flush();
    assert.equal(clients[1].ended, true);
  });
});
