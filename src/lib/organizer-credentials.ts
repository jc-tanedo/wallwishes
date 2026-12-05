import { getRecentSessions, removeRecentSession, saveRecentSession, type RecentSessionEntry } from './recent-sessions';
import type { SessionAdmin, SessionPublic } from './types';

const sessionKey = (id: string) => `wallwishes-admin-${id}`;

export function findOrganizerKey(id: string, linkKey?: string | null) {
  if (linkKey?.trim()) return linkKey.trim();
  try {
    const key = window.sessionStorage.getItem(sessionKey(id));
    if (key) return key;
  } catch {
    // The browser may block session storage.
  }
  return getRecentSessions().find((entry) => entry.sessionId === id)?.adminToken ?? '';
}

export function rememberOrganizerKey(session: Pick<SessionAdmin | SessionPublic, 'id' | 'title' | 'seed_color'>, key: string): RecentSessionEntry[] {
  try {
    window.sessionStorage.setItem(sessionKey(session.id), key);
  } catch {
    // Recent Sessions can still provide the key.
  }
  return saveRecentSession({
    sessionId: session.id, title: session.title, seedColor: session.seed_color,
    adminToken: key, lastVisitedAt: new Date().toISOString(),
  });
}

export function forgetOrganizerSession(id: string) {
  try {
    window.sessionStorage.removeItem(sessionKey(id));
  } catch {
    // The browser may block session storage.
  }
  return removeRecentSession(id);
}
