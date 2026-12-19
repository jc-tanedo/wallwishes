import crypto from 'node:crypto';
import { getPledge, getSession, notifySessionChannel } from './db';
import { createPostgresClient, isPostgresConfigured } from './postgres.mjs';
import { toPublicSession, toPublicPledge, type PledgeRecord, type SSEEventPayload, type SessionPublic } from './types';

export const PG_EVENTS_CHANNEL = 'wallwishes_events';

export type SessionListener = (event: SSEEventPayload, wasVisible?: boolean, showNames?: boolean) => void;

export type PgNotifyMessage =
  | { originId: string; sessionId: string; type: 'pledge:created'; pledgeId: string; wasVisible?: boolean }
  | { originId: string; sessionId: string; type: 'pledge:updated'; pledgeId: string; wasVisible?: boolean }
  | { originId: string; sessionId: string; type: 'pledge:deleted'; pledgeId: string; wasVisible?: boolean }
  | { originId: string; sessionId: string; type: 'pledge:spotlight'; pledgeId: string; wasVisible?: boolean }
  | { originId: string; sessionId: string; type: 'session:updated' | 'session:deleted' | 'stream:revoked' };

export interface PgListenerClient {
  connect: () => Promise<unknown>;
  query: (text: string, values?: unknown[]) => Promise<unknown>;
  end: () => Promise<unknown>;
  on(
    event: 'notification',
    listener: (message: { channel: string; payload?: string }) => void
  ): unknown;
  on(event: 'error', listener: (err: Error) => void): unknown;
  on(event: 'end', listener: () => void): unknown;
}

export interface SessionEventBusDeps {
  originId?: string;
  isPgConfigured?: () => boolean;
  createListenerClient?: () => PgListenerClient;
  sendNotify?: (channel: string, payload: string) => Promise<void>;
  fetchPledge?: (sessionId: string, pledgeId: string) => Promise<PledgeRecord | null>;
  fetchSession?: (sessionId: string) => Promise<SessionPublic | null>;
}

export interface SessionEventBus {
  subscribe: (sessionId: string, listener: SessionListener) => () => void;
  publish: (sessionId: string, event: SSEEventPayload, wasVisible?: boolean, showNames?: boolean) => void;
}

function sanitizeEvent(event: SSEEventPayload): SSEEventPayload {
  if (
    event.type === 'pledge:created' ||
    event.type === 'pledge:updated' ||
    event.type === 'pledge:spotlight'
  ) {
    return { ...event, pledge: toPublicPledge(event.pledge) };
  }
  return event.type === 'session:updated' ? { ...event, session: toPublicSession(event.session) } : event;
}

export function encodePgNotification(
  originId: string,
  sessionId: string,
  event: SSEEventPayload,
  wasVisible?: boolean
): string | null {
  switch (event.type) {
    case 'connected':
      return null;
    case 'pledge:deleted':
      return JSON.stringify({
        originId,
        sessionId,
        type: event.type,
        pledgeId: event.pledgeId,
        wasVisible,
      } satisfies PgNotifyMessage);
    case 'pledge:created':
    case 'pledge:updated':
    case 'pledge:spotlight':
      return JSON.stringify({
        originId,
        sessionId,
        type: event.type,
        pledgeId: event.pledge.id,
        wasVisible,
      } satisfies PgNotifyMessage);
    case 'session:updated':
    case 'session:deleted':
    case 'stream:revoked':
      return JSON.stringify({
        originId,
        sessionId,
        type: event.type,
      } satisfies PgNotifyMessage);
  }
}

export function decodePgNotification(payload: string | undefined): PgNotifyMessage | null {
  if (!payload) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(payload);
  } catch {
    return null;
  }

  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const originId = typeof obj.originId === 'string' && obj.originId ? obj.originId : null;
  const sessionId = typeof obj.sessionId === 'string' && obj.sessionId ? obj.sessionId : null;
  if (!originId || !sessionId) return null;

  if (obj.type === 'session:updated' || obj.type === 'session:deleted' || obj.type === 'stream:revoked') {
    return { originId, sessionId, type: obj.type };
  }

  if (
    obj.type === 'pledge:created' ||
    obj.type === 'pledge:updated' ||
    obj.type === 'pledge:deleted' ||
    obj.type === 'pledge:spotlight'
  ) {
    const pledgeId = typeof obj.pledgeId === 'string' && obj.pledgeId ? obj.pledgeId : null;
    if (!pledgeId) return null;
    return { originId, sessionId, type: obj.type, pledgeId, ...(typeof obj.wasVisible === 'boolean' ? { wasVisible: obj.wasVisible } : {}) };
  }

  return null;
}

export function createSessionEventBus(deps?: SessionEventBusDeps): SessionEventBus {
  const originId = deps?.originId ?? crypto.randomUUID();
  const isPgConfigured = deps?.isPgConfigured ?? isPostgresConfigured;
  const createListenerClient: () => PgListenerClient =
    deps?.createListenerClient ?? createPostgresClient;
  const sendNotify = deps?.sendNotify ?? notifySessionChannel;
  const fetchPledge = deps?.fetchPledge ?? getPledge;
  const fetchSession = deps?.fetchSession ?? (async (id: string) => {
    const session = await getSession(id);
    return session && toPublicSession(session);
  });

  const bus = new Map<string, Set<SessionListener>>();
  let activeClient: PgListenerClient | null = null;
  let connectPromise: Promise<void> | null = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let reconnectDelayMs = 1_000;
  let closingIntentionally = false;

  function clearReconnectTimer(): void {
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  }

  function closeClient(client: PgListenerClient): void {
    closingIntentionally = true;
    if (activeClient === client) {
      activeClient = null;
    }
    void client.end().catch(() => {});
  }

  function scheduleReconnect(failedClient?: PgListenerClient): void {
    if (failedClient && activeClient !== failedClient) return;
    if (failedClient) {
      activeClient = null;
    }
    if (closingIntentionally || bus.size === 0 || !isPgConfigured()) return;
    if (reconnectTimer) return;

    const delay = reconnectDelayMs;
    reconnectDelayMs = Math.min(30_000, reconnectDelayMs * 2);
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      void ensureListener();
    }, delay);
    reconnectTimer.unref?.();
  }

  function dispatchLocal(sessionId: string, event: SSEEventPayload, wasVisible?: boolean, showNames?: boolean): void {
    const listeners = bus.get(sessionId);
    if (!listeners || listeners.size === 0) return;

    const safeEvent = sanitizeEvent(event);
    for (const listener of listeners) {
      try {
        listener(safeEvent, wasVisible, showNames);
      } catch {
        // Ignore individual broken stream callbacks
      }
    }
  }

  async function handlePgPayload(rawPayload: string | undefined): Promise<void> {
    const msg = decodePgNotification(rawPayload);
    if (!msg || msg.originId === originId) return;

    const listeners = bus.get(msg.sessionId);
    if (!listeners || listeners.size === 0) return;

    if (msg.type === 'pledge:deleted') {
      dispatchLocal(msg.sessionId, { type: 'pledge:deleted', pledgeId: msg.pledgeId }, msg.wasVisible);
      return;
    }

    if (msg.type === 'session:updated') {
      const session = await fetchSession(msg.sessionId);
      if (session) {
        dispatchLocal(msg.sessionId, { type: 'session:updated', session });
      }
      return;
    }

    if (msg.type === 'session:deleted') {
      dispatchLocal(msg.sessionId, { type: 'session:deleted' });
      return;
    }
    if (msg.type === 'stream:revoked') {
      dispatchLocal(msg.sessionId, { type: 'stream:revoked', reason: 'key-rotated' });
      return;
    }
    if (!('pledgeId' in msg)) return;
    const pledge = await fetchPledge(msg.sessionId, msg.pledgeId);
    if (pledge) {
      const showNames = pledge.review_text ? (await fetchSession(msg.sessionId))?.show_pledge_names : true;
      dispatchLocal(msg.sessionId, { type: msg.type, pledge: toPublicPledge(pledge) }, msg.wasVisible, showNames);
    }
  }

  function ensureListener(): Promise<void> {
    if (!isPgConfigured() || bus.size === 0 || activeClient) {
      return Promise.resolve();
    }
    if (connectPromise) return connectPromise;

    clearReconnectTimer();
    closingIntentionally = false;

    connectPromise = (async () => {
      const client = createListenerClient();
      activeClient = client;

      client.on('notification', (msg: { channel: string; payload?: string }) => {
        if (msg.channel !== PG_EVENTS_CHANNEL) return;
        void handlePgPayload(msg.payload).catch(() => {});
      });

      client.on('error', () => {
        scheduleReconnect(client);
      });

      client.on('end', () => {
        scheduleReconnect(client);
      });

      try {
        await client.connect();
        await client.query(`LISTEN ${PG_EVENTS_CHANNEL}`);
        reconnectDelayMs = 1_000;
        if (closingIntentionally || bus.size === 0) {
          closeClient(client);
        }
      } catch {
        if (activeClient === client) {
          activeClient = null;
          void client.end().catch(() => {});
          if (!closingIntentionally && bus.size > 0) {
            scheduleReconnect();
          }
        }
      } finally {
        connectPromise = null;
      }
    })();

    return connectPromise;
  }

  function subscribe(sessionId: string, listener: SessionListener): () => void {
    let listeners = bus.get(sessionId);
    if (!listeners) {
      listeners = new Set();
      bus.set(sessionId, listeners);
    }
    listeners.add(listener);
    void ensureListener();

    return () => {
      const current = bus.get(sessionId);
      if (!current) return;
      current.delete(listener);
      if (current.size === 0) {
        bus.delete(sessionId);
      }
      if (bus.size === 0) {
        closingIntentionally = true;
        clearReconnectTimer();
        if (activeClient) {
          closeClient(activeClient);
        }
      }
    };
  }

  function publish(sessionId: string, event: SSEEventPayload, wasVisible?: boolean, showNames?: boolean): void {
    const safeEvent = sanitizeEvent(event);
    dispatchLocal(sessionId, safeEvent, wasVisible, showNames);

    if (!isPgConfigured()) return;
    const encoded = encodePgNotification(originId, sessionId, safeEvent, wasVisible);
    if (!encoded) return;

    void sendNotify(PG_EVENTS_CHANNEL, encoded).catch((error) => {
      console.error(
        'WallWishes PG NOTIFY failed',
        error instanceof Error ? error.message : 'Unknown error'
      );
    });
  }

  return { subscribe, publish };
}

const globalForEvents = globalThis as typeof globalThis & {
  __wallwishesEventBus?: SessionEventBus;
};

function getDefaultBus(): SessionEventBus {
  if (!globalForEvents.__wallwishesEventBus) {
    globalForEvents.__wallwishesEventBus = createSessionEventBus();
  }
  return globalForEvents.__wallwishesEventBus;
}

export function subscribeSession(sessionId: string, listener: SessionListener): () => void {
  return getDefaultBus().subscribe(sessionId, listener);
}

export function publishSessionEvent(sessionId: string, event: SSEEventPayload, wasVisible?: boolean, showNames?: boolean): void {
  getDefaultBus().publish(sessionId, event, wasVisible, showNames);
}
