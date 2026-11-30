import type { SSEEventPayload } from './types';

type SessionListener = (event: SSEEventPayload) => void;

const globalForEvents = globalThis as typeof globalThis & {
  __wallwishesBus?: Map<string, Set<SessionListener>>;
};

function getBus(): Map<string, Set<SessionListener>> {
  if (!globalForEvents.__wallwishesBus) {
    globalForEvents.__wallwishesBus = new Map();
  }
  return globalForEvents.__wallwishesBus;
}

export function subscribeSession(sessionId: string, listener: SessionListener): () => void {
  const bus = getBus();
  let listeners = bus.get(sessionId);
  if (!listeners) {
    listeners = new Set();
    bus.set(sessionId, listeners);
  }
  listeners.add(listener);

  return () => {
    const current = bus.get(sessionId);
    if (!current) return;
    current.delete(listener);
    if (current.size === 0) {
      bus.delete(sessionId);
    }
  };
}

export function publishSessionEvent(sessionId: string, event: SSEEventPayload): void {
  const listeners = getBus().get(sessionId);
  if (!listeners || listeners.size === 0) return;

  for (const listener of listeners) {
    try {
      listener(event);
    } catch {
      // Ignore individual broken stream callbacks
    }
  }
}
