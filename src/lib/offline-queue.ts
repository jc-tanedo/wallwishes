export type SubmitOutcome = 'synced' | 'retry' | 'permanent-failure';

export interface QueuedPledgePayload {
  name: string;
  organization: string | null;
  email: string | null;
  phone: string | null;
  message: string | null;
  review_text?: string | null;
  rating?: number | null;
  paths: string[];
}

export interface QueuedPledge {
  localId: string;
  sessionId: string;
  queuedAt: number;
  attempts: number;
  lastError?: string;
  payload: QueuedPledgePayload;
}

export interface OfflineQueueStorage {
  put: (item: QueuedPledge) => Promise<void>;
  getBySession: (sessionId: string) => Promise<QueuedPledge[]>;
  delete: (localId: string) => Promise<void>;
}

export interface SyncResult {
  synced: number;
  dropped: number;
  remaining: number;
}

export function classifyPledgeSubmitOutcome(status: number | null): SubmitOutcome {
  if (status !== null && status >= 200 && status < 300) {
    return 'synced';
  }
  if (status === null || status >= 500 || status === 429) {
    return 'retry';
  }
  return 'permanent-failure';
}

function generateLocalId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `local-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createMemoryQueueStorage(): OfflineQueueStorage {
  const items = new Map<string, QueuedPledge>();

  return {
    async put(item) {
      items.set(item.localId, {
        ...item,
        payload: { ...item.payload, paths: [...item.payload.paths] },
      });
    },
    async getBySession(sessionId) {
      return [...items.values()]
        .filter((item) => item.sessionId === sessionId)
        .sort((a, b) => a.queuedAt - b.queuedAt)
        .map((item) => ({
          ...item,
          payload: { ...item.payload, paths: [...item.payload.paths] },
        }));
    },
    async delete(localId) {
      items.delete(localId);
    },
  };
}

const STORE_NAME = 'pledges';
const SESSION_INDEX = 'by_session';

export function createIndexedDbQueueStorage(
  dbName = 'wallwishes-offline-queue'
): OfflineQueueStorage {
  const fallback = createMemoryQueueStorage();
  let dbPromise: Promise<IDBDatabase> | null = null;
  let useFallback = typeof window === 'undefined' || !('indexedDB' in window);

  function openDb(): Promise<IDBDatabase> {
    if (useFallback) {
      return Promise.reject(new Error('IndexedDB unavailable'));
    }
    if (dbPromise) return dbPromise;

    dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      try {
        const request = window.indexedDB.open(dbName, 1);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            const store = db.createObjectStore(STORE_NAME, { keyPath: 'localId' });
            store.createIndex(SESSION_INDEX, 'sessionId', { unique: false });
          }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
      } catch (error) {
        reject(error);
      }
    }).catch((error) => {
      useFallback = true;
      dbPromise = null;
      throw error;
    });

    return dbPromise;
  }

  return {
    async put(item) {
      try {
        const db = await openDb();
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          tx.objectStore(STORE_NAME).put(item);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error ?? new Error('IndexedDB write failed'));
        });
      } catch {
        await fallback.put(item);
      }
    },
    async getBySession(sessionId) {
      try {
        const db = await openDb();
        const rows = await new Promise<QueuedPledge[]>((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readonly');
          const index = tx.objectStore(STORE_NAME).index(SESSION_INDEX);
          const req = index.getAll(sessionId);
          req.onsuccess = () => resolve((req.result as QueuedPledge[]) ?? []);
          req.onerror = () => reject(req.error ?? new Error('IndexedDB read failed'));
        });
        return rows.sort((a, b) => a.queuedAt - b.queuedAt);
      } catch {
        return fallback.getBySession(sessionId);
      }
    },
    async delete(localId) {
      try {
        const db = await openDb();
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          tx.objectStore(STORE_NAME).delete(localId);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error ?? new Error('IndexedDB delete failed'));
        });
      } catch {
        await fallback.delete(localId);
      }
    },
  };
}

export function createOfflinePledgeQueue(
  storage: OfflineQueueStorage = createMemoryQueueStorage(),
  clock: { now(): number } = { now: Date.now }
) {
  let lastTimestamp = 0;
  const inFlightSyncs = new Map<string, Promise<SyncResult>>();

  async function enqueue(sessionId: string, payload: QueuedPledgePayload): Promise<QueuedPledge> {
    const now = clock.now();
    lastTimestamp = Math.max(now, lastTimestamp + 1);

    const item: QueuedPledge = {
      localId: generateLocalId(),
      sessionId,
      queuedAt: lastTimestamp,
      attempts: 0,
      payload: {
        ...payload,
        paths: [...payload.paths],
      },
    };
    await storage.put(item);
    return item;
  }

  async function list(sessionId: string): Promise<QueuedPledge[]> {
    return storage.getBySession(sessionId);
  }

  async function remove(localId: string): Promise<void> {
    await storage.delete(localId);
  }

  async function sync(
    sessionId: string,
    submitFn: (item: QueuedPledge) => Promise<{ outcome: SubmitOutcome; error?: string }>
  ): Promise<SyncResult> {
    const existing = inFlightSyncs.get(sessionId);
    if (existing) return existing;

    const promise = (async (): Promise<SyncResult> => {
      const items = await storage.getBySession(sessionId);
      let synced = 0;
      let dropped = 0;

      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        let result: { outcome: SubmitOutcome; error?: string };
        try {
          result = await submitFn(item);
        } catch (error) {
          result = {
            outcome: 'retry',
            error: error instanceof Error ? error.message : 'Network error',
          };
        }

        if (result.outcome === 'synced') {
          await storage.delete(item.localId);
          synced += 1;
          continue;
        }

        if (result.outcome === 'permanent-failure') {
          await storage.delete(item.localId);
          dropped += 1;
          continue;
        }

        await storage.put({
          ...item,
          attempts: item.attempts + 1,
          lastError: result.error,
        });
        return {
          synced,
          dropped,
          remaining: items.length - i,
        };
      }

      return { synced, dropped, remaining: 0 };
    })().finally(() => {
      inFlightSyncs.delete(sessionId);
    });

    inFlightSyncs.set(sessionId, promise);
    return promise;
  }

  return {
    enqueue,
    list,
    remove,
    sync,
  };
}
