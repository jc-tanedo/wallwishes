import assert from 'node:assert/strict';
import test from 'node:test';
import { createWallController, isSpotlightBlocking, type SpotlightState } from '@/lib/live-session/wall';
import { createKioskController } from '@/lib/live-session/kiosk';
import { createMemoryQueueStorage } from '@/lib/offline-queue';
import { toPublicSession, createSessionSchema, type PledgePublic, type SSEEventPayload } from '@/lib/types';

const session = toPublicSession({
  ...createSessionSchema.parse({ title: 'Town hall', engagement_config: { goal_enabled: true, goal_target: 8 } }),
  id: 'townhall', created_at: '', updated_at: '', archived_at: null, showcase_background: null,
});
function spotlightPledgeId(spotlight: SpotlightState) {
  return spotlight.status === 'spotlight' ? spotlight.pledge.id : undefined;
}
const pledge = (id: string, seq: string): PledgePublic => ({
  id, seq, session_id: session.id, name: id, organization: null, message: null,
  signature_svg: '', signature_strokes: { width: 1, height: 1, viewBox: '0 0 1 1', paths: [] },
  is_hidden: false, moderation_status: 'approved', created_at: '2026-01-01T00:00:00Z',
});
function fixture() {
  let event: (value: SSEEventPayload) => void = () => {};
  let onOpen = () => {};
  let now = 0;
  let nextTimer = 0;
  const timers = new Map<number, { at: number; run: () => void }>();
  const transport = {
    request: async (path: string, init?: RequestInit) => init?.method === 'POST'
      ? Response.json({}, { status: 429 })
      : Response.json(path.endsWith('/pledges') ? { pledges: [] } : { session }),
    subscribe(_: string, handlers: { event: typeof event; open: () => void }) {
      event = handlers.event;
      onOpen = handlers.open;
      return () => { event = () => {}; onOpen = () => {}; };
    },
  };
  return {
    ports: {
      transport,
      storage: { getTheme: (_id: string): 'light' | 'dark' | null => null, setTheme: (_id: string, _mode: 'light' | 'dark' | null) => {} },
      clock: {
        now: () => now,
        schedule(delay: number, run: () => void) {
          const id = nextTimer++;
          timers.set(id, { at: now + delay, run });
          return () => { timers.delete(id); };
        },
      },
    },
    emit: (value: SSEEventPayload) => event(value),
    open: () => onOpen(),
    advance(milliseconds: number) {
      const end = now + milliseconds;
      while (true) {
        const next = [...timers.entries()].sort(([, a], [, b]) => a.at - b.at)[0];
        if (!next || next[1].at > end) break;
        timers.delete(next[0]);
        now = next[1].at;
        next[1].run();
      }
      now = end;
    },
  };
}

test('Wall models spotlight, landing, highlight, and idle as exclusive transitions', async (t) => {
  const { ports, emit, advance } = fixture();
  const wall = createWallController(session.id, ports);
  t.after(wall.start());
  await wall.actions.resync();
  const first = pledge('First', '1');
  emit({ type: 'pledge:created', pledge: first });
  assert.deepEqual(wall.getSnapshot().spotlight, { status: 'spotlight', pledge: first, ready: false });

  advance(session.spotlight_seconds * 1000);
  assert.deepEqual(wall.getSnapshot().spotlight, { status: 'spotlight', pledge: first, ready: true });
  wall.actions.finishSpotlight(first.id, true);
  assert.deepEqual(wall.getSnapshot().spotlight, { status: 'landing', pledgeId: first.id });
  wall.actions.finishLanding(first.id);
  assert.deepEqual(wall.getSnapshot().spotlight, { status: 'highlight', pledgeId: first.id });
  advance(3500);
  assert.deepEqual(wall.getSnapshot().spotlight, { status: 'idle' });
});

test('isSpotlightBlocking and finishSpotlight without landing preserve queue and auto-paging', async (t) => {
  assert.equal(isSpotlightBlocking({ status: 'idle' }), false);
  assert.equal(isSpotlightBlocking({ status: 'highlight', pledgeId: 'p1' }), false);
  assert.equal(isSpotlightBlocking({ status: 'landing', pledgeId: 'p1' }), true);
  assert.equal(isSpotlightBlocking({ status: 'spotlight', pledge: pledge('p1', '1'), ready: false }), true);

  const initialPledges = Array.from({ length: 16 }, (_, i) => pledge(`Init-${i + 1}`, String(i + 1)));
  const { ports, emit, advance } = fixture();
  ports.transport.request = async (path) =>
    Response.json(path.endsWith('/pledges') ? { pledges: initialPledges } : { session });
  const wall = createWallController(session.id, ports);
  t.after(wall.start());
  await wall.actions.resync();

  assert.equal(wall.getSnapshot().page, 0);
  advance(session.page_interval_seconds * 1000);
  assert.equal(wall.getSnapshot().page, 1);

  const incomingA = pledge('IncomingA', '17');
  const incomingB = pledge('IncomingB', '18');
  emit({ type: 'pledge:created', pledge: incomingA });
  emit({ type: 'pledge:created', pledge: incomingB });
  assert.equal(wall.getSnapshot().spotlight.status, 'spotlight');
  assert.equal(spotlightPledgeId(wall.getSnapshot().spotlight), incomingA.id);

  // Auto-paging stays paused during spotlight and landing
  const pageDuringSpotlight = wall.getSnapshot().page;
  advance(session.page_interval_seconds * 1000);
  assert.equal(wall.getSnapshot().page, pageDuringSpotlight);

  wall.actions.finishSpotlight(incomingA.id, true);
  assert.equal(wall.getSnapshot().spotlight.status, 'landing');
  advance(session.page_interval_seconds * 1000);
  assert.equal(wall.getSnapshot().page, pageDuringSpotlight);

  wall.actions.finishLanding(incomingA.id);
  assert.equal(spotlightPledgeId(wall.getSnapshot().spotlight), incomingB.id);

  // finishSpotlight(..., false) skips landing and goes straight to highlight, allowing auto-paging to resume
  wall.actions.finishSpotlight(incomingB.id, false);
  assert.deepEqual(wall.getSnapshot().spotlight, { status: 'highlight', pledgeId: incomingB.id });
  const pageAtHighlight = wall.getSnapshot().page;
  advance(session.page_interval_seconds * 1000);
  assert.equal(wall.getSnapshot().spotlight.status, 'idle');
  assert.notEqual(wall.getSnapshot().page, pageAtHighlight);
});

test('Wall ignores a stale landing completion after its spotlight has changed', async (t) => {
  const { ports, emit } = fixture();
  const wall = createWallController(session.id, ports);
  t.after(wall.start());
  await wall.actions.resync();
  const first = pledge('First', '1');
  const second = pledge('Second', '2');
  emit({ type: 'pledge:created', pledge: first });
  emit({ type: 'pledge:created', pledge: second });
  wall.actions.finishSpotlight(first.id, true);
  wall.actions.finishLanding(first.id);
  assert.equal(wall.getSnapshot().spotlight.status, 'spotlight');
  wall.actions.finishLanding(first.id);
  assert.equal(wall.getSnapshot().spotlight.status, 'spotlight');
  assert.equal(spotlightPledgeId(wall.getSnapshot().spotlight), second.id);
});

test('Wall switches style live without interrupting the current spotlight', async (t) => {
  const { ports, emit } = fixture();
  const wall = createWallController(session.id, ports);
  t.after(wall.start());
  await wall.actions.resync();
  emit({ type: 'pledge:created', pledge: pledge('First', '1') });
  for (const wall_style of ['corkboard', 'pegboard', 'guestbook', 'plaques', 'gala', 'blueprint', 'classic'] as const) {
    emit({ type: 'session:updated', session: {
      ...session, engagement_config: { ...session.engagement_config, wall_style },
    } });
    assert.equal(wall.getSnapshot().session?.engagement_config.wall_style, wall_style);
    assert.equal(wall.getSnapshot().spotlight.status, 'spotlight');
    assert.equal(spotlightPledgeId(wall.getSnapshot().spotlight), 'First');
  }
});

test('Wall cancels a removed spotlight, preserves sequence order, and celebrates each milestone once', async (t) => {
  const { ports, emit, advance } = fixture();
  const wall = createWallController(session.id, ports);
  t.after(wall.start());
  await wall.actions.resync();
  const first = pledge('First', '9');
  const second = pledge('Second', '10');
  emit({ type: 'pledge:created', pledge: second });
  emit({ type: 'pledge:created', pledge: first });
  assert.equal(wall.getSnapshot().spotlight.status, 'spotlight');
  assert.equal(spotlightPledgeId(wall.getSnapshot().spotlight), second.id);
  assert.equal(wall.getSnapshot().celebration?.count, 2);
  assert.deepEqual(wall.getSnapshot().pledges.map((item) => item.id), [first.id, second.id]);
  emit({ type: 'pledge:deleted', pledgeId: second.id });
  assert.equal(wall.getSnapshot().spotlight.status, 'spotlight');
  assert.equal(spotlightPledgeId(wall.getSnapshot().spotlight), first.id);
  advance(5500);
  assert.equal(wall.getSnapshot().celebration, null);
  emit({ type: 'pledge:updated', pledge: second });
  assert.equal(wall.getSnapshot().celebration, null);
});

test('Kiosk queues a rate-limited Pledge and pauses the receipt countdown', async (t) => {
  const { ports, advance } = fixture();
  const queue = createMemoryQueueStorage();
  const kiosk = createKioskController(session.id, ports, queue);
  t.after(kiosk.start());
  await kiosk.actions.resync();
  await kiosk.actions.submit({ name: 'Attendee', paths: ['M 10 10 L 50 50'],
    organization: null, email: null, phone: null, message: null });
  assert.equal(kiosk.getSnapshot().submittedOffline, true);
  assert.equal((await queue.getBySession(session.id)).length, 1);
  kiosk.actions.pauseCountdown(true);
  advance(6000);
  assert.equal(kiosk.getSnapshot().countdown, 5);
  kiosk.actions.pauseCountdown(false);
  advance(5000);
  assert.equal(kiosk.getSnapshot().submittedPledge, null);
});

test('Keepsake reconnects and ignores a response after the screen closes', async () => {
  const { createKeepsakeController } = await import('@/lib/live-session/keepsake');
  const { ports, open } = fixture();
  const responses: Array<(response: Response) => void> = [];
  ports.transport.request = async () => new Promise((resolve) => responses.push(resolve));
  const keepsake = createKeepsakeController(session.id, 'first', ports);
  const stop = keepsake.start();
  open();
  assert.equal(responses.length, 2);
  responses[1](Response.json({ session, pledge: pledge('Current', '2') }));
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.equal(keepsake.getSnapshot().pledge?.id, 'Current');
  stop();
  responses[0](Response.json({ session, pledge: pledge('Stale', '1') }));
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.equal(keepsake.getSnapshot().pledge?.id, 'Current');
});

test('Kiosk clears abandoned inputs at idle and unlocks locally only after a full hold', async (t) => {
  const { ports, emit, advance } = fixture();
  const kiosk = createKioskController(session.id, ports, createMemoryQueueStorage());
  t.after(kiosk.start());
  await kiosk.actions.resync();
  emit({
    type: 'session:updated',
    session: {
      ...session,
      kiosk_config: { ...session.kiosk_config, lock_enabled: true, attract_enabled: true, attract_idle_seconds: 15 },
    },
  });
  const resetVersion = kiosk.getSnapshot().resetVersion;
  let unlocked = false;
  kiosk.actions.beginLongPress(() => { unlocked = true; });
  advance(2499);
  assert.equal(unlocked, false);
  assert.equal(kiosk.actions.cancelLongPress(), true);
  advance(1);
  assert.equal(kiosk.getSnapshot().unlockedLocally, false);
  kiosk.actions.beginLongPress(() => { unlocked = true; });
  advance(2500);
  assert.equal(unlocked, true);
  assert.equal(kiosk.getSnapshot().unlockedLocally, true);
  advance(10000);
  assert.equal(kiosk.getSnapshot().attractVisible, true);
  assert.equal(kiosk.getSnapshot().resetVersion, resetVersion + 1);
});

test('a live Session theme change clears its own override only', async (t) => {
  const { ports, emit } = fixture();
  const overrides = new Map<string, 'light' | 'dark'>([['other', 'dark']]);
  ports.storage.getTheme = (id: string) => overrides.get(id) ?? null;
  ports.storage.setTheme = (id: string, value: 'light' | 'dark' | null) => {
    if (value) overrides.set(id, value);
    else overrides.delete(id);
  };
  const wall = createWallController(session.id, ports);
  t.after(wall.start());
  await wall.actions.resync();
  wall.actions.changeTheme('dark');
  await wall.actions.resync();
  assert.equal(wall.getSnapshot().theme, 'dark');
  assert.equal(overrides.get(session.id), 'dark');
  emit({ type: 'session:updated', session: { ...session, default_theme: 'dark' } });
  assert.equal(wall.getSnapshot().theme, 'dark');
  assert.equal(overrides.has(session.id), false);
  assert.equal(overrides.get('other'), 'dark');
});

test('Admin controller tracks SSE connectionStatus across connecting, live, reconnecting, and revocation', async (t) => {
  const { createAdminController } = await import('@/lib/live-session/admin');
  let onError = () => {};
  const { ports, open, emit } = fixture();
  const screenPorts: import('@/lib/live-session/runtime').ScreenPorts = {
    ...ports,
    transport: {
      request: async (path) =>
        Response.json(path.includes('/pledges') ? { pledges: [] } : { session }),
      subscribe(path, handlers) {
        onError = handlers.error;
        return ports.transport.subscribe(path, handlers);
      },
    },
  };

  const admin = createAdminController(session.id, 'tok-123', screenPorts);
  assert.equal(admin.getSnapshot().connectionStatus, 'connecting');
  t.after(admin.start());
  assert.equal(admin.getSnapshot().connectionStatus, 'connecting');

  open();
  await admin.actions.resync();
  assert.equal(admin.getSnapshot().connectionStatus, 'live');
  assert.equal(admin.getSnapshot().access, 'active');

  onError();
  assert.equal(admin.getSnapshot().connectionStatus, 'reconnecting');

  emit({ type: 'stream:revoked', reason: 'key-rotated' });
  assert.equal(admin.getSnapshot().access, 'revoked');
});
