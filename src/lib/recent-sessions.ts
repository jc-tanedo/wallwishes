export interface RecentSessionEntry {
  sessionId: string;
  title: string;
  seedColor: string;
  adminToken?: string;
  lastVisitedAt: string;
}

const STORAGE_KEY = 'wallwishes-recent-sessions';
const MAX_ITEMS = 12;

export function getRecentSessions(): RecentSessionEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RecentSessionEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveRecentSession(entry: RecentSessionEntry): RecentSessionEntry[] {
  if (typeof window === 'undefined') return [];
  const existing = getRecentSessions();
  const prev = existing.find((item) => item.sessionId === entry.sessionId);
  const merged: RecentSessionEntry = {
    sessionId: entry.sessionId,
    title: entry.title || prev?.title || entry.sessionId,
    seedColor: entry.seedColor || prev?.seedColor || '#4A3B8C',
    adminToken: entry.adminToken || prev?.adminToken,
    lastVisitedAt: entry.lastVisitedAt || new Date().toISOString(),
  };

  const next = [merged, ...existing.filter((i) => i.sessionId !== entry.sessionId)].slice(
    0,
    MAX_ITEMS
  );

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }

  return next;
}

export function removeRecentSession(sessionId: string): RecentSessionEntry[] {
  if (typeof window === 'undefined') return [];
  const next = getRecentSessions().filter((i) => i.sessionId !== sessionId);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}
