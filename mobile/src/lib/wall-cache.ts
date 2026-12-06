import type { PledgeRecord, SessionAdmin, SessionPublic } from '@wallwishes/types';
import { normalizeServerBaseUrl } from '@wallwishes/url';
import type { KeyValueStore } from './storage-adapters';

export interface CachedWallSnapshot {
  session: SessionPublic | SessionAdmin;
  pledges: PledgeRecord[];
  cachedAt: string;
}

export interface WallCache {
  save(
    baseUrl: string,
    sessionId: string,
    payload: { session: SessionPublic | SessionAdmin; pledges: PledgeRecord[]; cachedAt?: string }
  ): Promise<CachedWallSnapshot>;
  load(baseUrl: string, sessionId: string): Promise<CachedWallSnapshot | null>;
  remove(baseUrl: string, sessionId: string): Promise<void>;
  clearInstance(baseUrl: string): Promise<void>;
  listSessionIds(baseUrl: string): Promise<string[]>;
}

function canonicalizeBaseUrl(rawUrl: string): string {
  const normalized = normalizeServerBaseUrl(rawUrl);
  return normalized.ok ? normalized.baseUrl : rawUrl.trim().replace(/\/+$/, '');
}

function instancePrefix(baseUrl: string): string {
  return `wallwishes:wall-cache:v1:${encodeURIComponent(canonicalizeBaseUrl(baseUrl))}:`;
}

function cacheEntryKey(baseUrl: string, sessionId: string): string {
  return `${instancePrefix(baseUrl)}${encodeURIComponent(sessionId)}`;
}

function cacheIndexKey(baseUrl: string): string {
  return `wallwishes:wall-cache-index:v1:${encodeURIComponent(canonicalizeBaseUrl(baseUrl))}`;
}

async function readIndex(kvStore: KeyValueStore, baseUrl: string): Promise<string[]> {
  const raw = await kvStore.getItem(cacheIndexKey(baseUrl));
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string' && item.length > 0)
      : [];
  } catch {
    return [];
  }
}

async function writeIndex(kvStore: KeyValueStore, baseUrl: string, sessionIds: string[]): Promise<void> {
  const unique = [...new Set(sessionIds)];
  if (unique.length === 0) {
    await kvStore.removeItem(cacheIndexKey(baseUrl));
    return;
  }
  await kvStore.setItem(cacheIndexKey(baseUrl), JSON.stringify(unique));
}

export function createWallCache(kvStore: KeyValueStore): WallCache {
  return {
    async save(baseUrl, sessionId, payload) {
      const snapshot: CachedWallSnapshot = {
        session: payload.session,
        pledges: payload.pledges,
        cachedAt: payload.cachedAt ?? new Date().toISOString(),
      };
      await kvStore.setItem(cacheEntryKey(baseUrl, sessionId), JSON.stringify(snapshot));
      const existingIds = await readIndex(kvStore, baseUrl);
      if (!existingIds.includes(sessionId)) {
        await writeIndex(kvStore, baseUrl, [...existingIds, sessionId]);
      }
      return snapshot;
    },

    async load(baseUrl, sessionId) {
      const raw = await kvStore.getItem(cacheEntryKey(baseUrl, sessionId));
      if (!raw) return null;
      try {
        const parsed = JSON.parse(raw) as Partial<CachedWallSnapshot> | null;
        if (
          !parsed ||
          typeof parsed !== 'object' ||
          !parsed.session ||
          !Array.isArray(parsed.pledges) ||
          typeof parsed.cachedAt !== 'string'
        ) {
          return null;
        }
        return parsed as CachedWallSnapshot;
      } catch {
        return null;
      }
    },

    async remove(baseUrl, sessionId) {
      await kvStore.removeItem(cacheEntryKey(baseUrl, sessionId));
      const existingIds = await readIndex(kvStore, baseUrl);
      const nextIds = existingIds.filter((id) => id !== sessionId);
      if (nextIds.length !== existingIds.length) {
        await writeIndex(kvStore, baseUrl, nextIds);
      }
    },

    async clearInstance(baseUrl) {
      const prefix = instancePrefix(baseUrl);
      const indexedIds = await readIndex(kvStore, baseUrl);
      const keysToDelete = new Set(indexedIds.map((id) => cacheEntryKey(baseUrl, id)));

      if (kvStore.getAllKeys) {
        const allKeys = await kvStore.getAllKeys();
        for (const key of allKeys) {
          if (key.startsWith(prefix)) keysToDelete.add(key);
        }
      }

      await Promise.all([
        ...[...keysToDelete].map((key) => kvStore.removeItem(key)),
        kvStore.removeItem(cacheIndexKey(baseUrl)),
      ]);
    },

    async listSessionIds(baseUrl) {
      return readIndex(kvStore, baseUrl);
    },
  };
}

/**
 * Returns only newly arrived 'pending' pledges compared to a prior snapshot.
 * Returns [] on initial load (previousPledges === null) to avoid alerting on pre-existing items.
 */
export function detectNewPendingPledges<
  T extends Pick<PledgeRecord, 'id' | 'moderation_status'>
>(previousPledges: readonly T[] | null, nextPledges: readonly T[]): T[] {
  if (previousPledges === null) return [];
  const knownIds = new Set(previousPledges.map((pledge) => pledge.id));
  return nextPledges.filter(
    (pledge) => pledge.moderation_status === 'pending' && !knownIds.has(pledge.id)
  );
}
