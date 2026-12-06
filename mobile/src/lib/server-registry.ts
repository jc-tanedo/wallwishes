import {
  DEFAULT_SERVER_URL,
  normalizeServerBaseUrl,
  parseAdminQrOrLink,
} from '@wallwishes/url';
import type { KeyValueStore, SecretStore } from './storage-adapters';
import { createWallCache, type WallCache } from './wall-cache';

export { DEFAULT_SERVER_URL, normalizeServerBaseUrl, parseAdminQrOrLink };

export type ServerHealthStatus = 'ready' | 'upgrade-required' | 'invalid-server' | 'unreachable';

export interface ServerProbeResult {
  status: ServerHealthStatus;
  baseUrl: string;
  isPlainHttp: boolean;
  isPrivateNetwork: boolean;
  version?: string;
  mobileApiVersion?: number;
  basePath?: string;
  database?: string;
  capabilities?: Record<string, boolean>;
  error?: string;
  httpStatus?: number;
}

export interface ServerInstanceRecord {
  baseUrl: string;
  label?: string;
  isPlainHttp: boolean;
  isPrivateNetwork: boolean;
  addedAt: string;
  lastConnectedAt?: string;
  lastHealthStatus?: ServerHealthStatus;
  serverVersion?: string;
  dashboardRole?: 'organizer' | 'super-admin';
}

export interface SavedWallRecord {
  sessionId: string;
  title: string;
  seedColor: string;
  archivedAt?: string | null;
  lastVisitedAt: string;
}

export interface ServerRegistry {
  getDefaultServerUrl(): string;
  listServers(): Promise<ServerInstanceRecord[]>;
  getActiveServerUrl(): Promise<string>;
  setActiveServerUrl(rawUrl: string): Promise<ServerInstanceRecord>;
  upsertServer(
    rawUrl: string,
    patch?: Partial<
      Pick<
        ServerInstanceRecord,
        'label' | 'lastConnectedAt' | 'lastHealthStatus' | 'serverVersion' | 'dashboardRole'
      >
    >
  ): Promise<ServerInstanceRecord>;
  removeServer(rawUrl: string): Promise<void>;
  getBearerToken(rawUrl: string): Promise<string | null>;
  setBearerToken(
    rawUrl: string,
    token: string,
    role?: 'organizer' | 'super-admin'
  ): Promise<void>;
  clearBearerToken(rawUrl: string): Promise<void>;
  listSavedWalls(rawUrl: string): Promise<SavedWallRecord[]>;
  saveWall(
    rawUrl: string,
    wall: {
      sessionId: string;
      title: string;
      seedColor: string;
      archivedAt?: string | null;
      lastVisitedAt?: string;
      adminToken?: string;
    }
  ): Promise<SavedWallRecord[]>;
  getOrganizerKey(rawUrl: string, sessionId: string): Promise<string | null>;
  setOrganizerKey(rawUrl: string, sessionId: string, key: string): Promise<void>;
  forgetWall(rawUrl: string, sessionId: string): Promise<void>;
  signOutInstance(rawUrl: string): Promise<void>;
}

const SERVERS_STORAGE_KEY = 'wallwishes:servers:v1';
const ACTIVE_SERVER_STORAGE_KEY = 'wallwishes:active-server:v1';
const MAX_SAVED_WALLS_PER_INSTANCE = 32;

function savedWallsStorageKey(baseUrl: string): string {
  return `wallwishes:saved-walls:v1:${encodeURIComponent(baseUrl)}`;
}

function bearerSecretKey(baseUrl: string): string {
  return `wallwishes.bearer.${baseUrl}`;
}

function organizerSecretKey(baseUrl: string, sessionId: string): string {
  return `wallwishes.orgkey.${baseUrl}.${sessionId}`;
}

function requireNormalizedServer(rawUrl: string) {
  const result = normalizeServerBaseUrl(rawUrl);
  if (!result.ok) {
    throw new Error(result.error);
  }
  return result;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Probes `<baseUrl>/api/health` and classifies the target into one of four states:
 * - `'ready'`: WallWishes v0.5+ with `mobileApiVersion >= 1` and healthy Postgres
 * - `'upgrade-required'`: older WallWishes server (e.g. v0.4.1 without mobileApiVersion >= 1)
 * - `'invalid-server'`: invalid URL, HTML page, or non-WallWishes JSON
 * - `'unreachable'`: network timeout/failure, gateway outage, or unhealthy database
 */
export async function probeServerHealth(
  rawUrl: string,
  options?: { fetchImpl?: typeof fetch; timeoutMs?: number }
): Promise<ServerProbeResult> {
  const normalized = normalizeServerBaseUrl(rawUrl);
  if (!normalized.ok) {
    return {
      status: 'invalid-server',
      baseUrl: rawUrl.trim(),
      isPlainHttp: false,
      isPrivateNetwork: false,
      error: normalized.error,
    };
  }

  const { baseUrl, isPlainHttp, isPrivateNetwork } = normalized;
  const fetchImpl = options?.fetchImpl ?? fetch;
  const timeoutMs = options?.timeoutMs ?? 8_000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    response = await fetchImpl(`${baseUrl}/api/health`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: controller.signal,
    });
  } catch (error) {
    return {
      status: 'unreachable',
      baseUrl,
      isPlainHttp,
      isPrivateNetwork,
      error: error instanceof Error ? error.message : 'Could not reach server',
    };
  } finally {
    clearTimeout(timer);
  }

  let bodyText = '';
  try {
    bodyText = await response.text();
  } catch {
    return {
      status: 'unreachable',
      baseUrl,
      isPlainHttp,
      isPrivateNetwork,
      httpStatus: response.status,
      error: 'Failed to read server health response',
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(bodyText);
  } catch {
    const gatewayDown = response.status >= 502 && response.status <= 504;
    return {
      status: gatewayDown ? 'unreachable' : 'invalid-server',
      baseUrl,
      isPlainHttp,
      isPrivateNetwork,
      httpStatus: response.status,
      error: gatewayDown
        ? `Server gateway error (HTTP ${response.status})`
        : 'Server did not return a WallWishes health payload',
    };
  }

  if (!isPlainObject(parsed)) {
    return {
      status: 'invalid-server',
      baseUrl,
      isPlainHttp,
      isPrivateNetwork,
      httpStatus: response.status,
      error: 'Unexpected health payload shape',
    };
  }

  const service = typeof parsed.service === 'string' ? parsed.service : undefined;
  const database = typeof parsed.database === 'string' ? parsed.database : undefined;
  const version = typeof parsed.version === 'string' ? parsed.version : undefined;
  const basePath = typeof parsed.basePath === 'string' ? parsed.basePath : undefined;
  const mobileApiVersion =
    typeof parsed.mobileApiVersion === 'number' && Number.isFinite(parsed.mobileApiVersion)
      ? parsed.mobileApiVersion
      : undefined;
  const ok = typeof parsed.ok === 'boolean' ? parsed.ok : undefined;
  const capabilities = isPlainObject(parsed.capabilities)
    ? Object.fromEntries(
        Object.entries(parsed.capabilities).filter(
          (entry): entry is [string, boolean] => typeof entry[1] === 'boolean'
        )
      )
    : undefined;

  if (service !== undefined && service !== 'wallwishes') {
    return {
      status: 'invalid-server',
      baseUrl,
      isPlainHttp,
      isPrivateNetwork,
      httpStatus: response.status,
      error: 'URL does not point to a WallWishes server',
    };
  }

  const looksLikeWallWishes =
    service === 'wallwishes' ||
    mobileApiVersion !== undefined ||
    (ok !== undefined && database === 'postgres');

  if (!looksLikeWallWishes) {
    return {
      status: 'invalid-server',
      baseUrl,
      isPlainHttp,
      isPrivateNetwork,
      httpStatus: response.status,
      error: 'URL does not point to a WallWishes server',
    };
  }

  if (mobileApiVersion === undefined || mobileApiVersion < 1) {
    return {
      status: 'upgrade-required',
      baseUrl,
      isPlainHttp,
      isPrivateNetwork,
      version,
      mobileApiVersion,
      basePath,
      database,
      httpStatus: response.status,
      error: 'WallWishes server upgrade required (v0.5.0+ needed for mobile app)',
    };
  }

  if (ok === true && response.ok) {
    return {
      status: 'ready',
      baseUrl,
      isPlainHttp,
      isPrivateNetwork,
      version,
      mobileApiVersion,
      basePath,
      database,
      ...(capabilities ? { capabilities } : {}),
      httpStatus: response.status,
    };
  }

  return {
    status: 'unreachable',
    baseUrl,
    isPlainHttp,
    isPrivateNetwork,
    version,
    mobileApiVersion,
    basePath,
    database,
    httpStatus: response.status,
    error: 'WallWishes server reported database unavailable',
  };
}

function defaultServerRecord(): ServerInstanceRecord {
  const normalized = requireNormalizedServer(DEFAULT_SERVER_URL);
  return {
    baseUrl: normalized.baseUrl,
    label: 'WallWishes Cloud',
    isPlainHttp: normalized.isPlainHttp,
    isPrivateNetwork: normalized.isPrivateNetwork,
    addedAt: new Date(0).toISOString(),
  };
}

export function createServerRegistry(adapters: {
  secretStore: SecretStore;
  keyValueStore: KeyValueStore;
  wallCache?: WallCache;
}): ServerRegistry {
  const { secretStore, keyValueStore } = adapters;
  const wallCache = adapters.wallCache ?? createWallCache(keyValueStore);

  async function readServers(): Promise<ServerInstanceRecord[]> {
    const raw = await keyValueStore.getItem(SERVERS_STORAGE_KEY);
    if (!raw) {
      return [defaultServerRecord()];
    }
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed) || parsed.length === 0) {
        return [defaultServerRecord()];
      }
      return parsed.filter(
        (item): item is ServerInstanceRecord =>
          isPlainObject(item) && typeof item.baseUrl === 'string' && item.baseUrl.length > 0
      );
    } catch {
      return [defaultServerRecord()];
    }
  }

  async function writeServers(servers: ServerInstanceRecord[]): Promise<void> {
    await keyValueStore.setItem(SERVERS_STORAGE_KEY, JSON.stringify(servers));
  }

  async function readSavedWalls(baseUrl: string): Promise<SavedWallRecord[]> {
    const raw = await keyValueStore.getItem(savedWallsStorageKey(baseUrl));
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter(
          (entry): entry is SavedWallRecord =>
            isPlainObject(entry) &&
            typeof entry.sessionId === 'string' &&
            entry.sessionId.length > 0
        )
        .map((entry) => ({
          sessionId: entry.sessionId,
          title: typeof entry.title === 'string' ? entry.title : entry.sessionId,
          seedColor: typeof entry.seedColor === 'string' ? entry.seedColor : '#4A3B8C',
          archivedAt: entry.archivedAt ?? null,
          lastVisitedAt:
            typeof entry.lastVisitedAt === 'string'
              ? entry.lastVisitedAt
              : new Date().toISOString(),
        }));
    } catch {
      return [];
    }
  }

  async function writeSavedWalls(baseUrl: string, walls: SavedWallRecord[]): Promise<void> {
    if (walls.length === 0) {
      await keyValueStore.removeItem(savedWallsStorageKey(baseUrl));
      return;
    }
    await keyValueStore.setItem(savedWallsStorageKey(baseUrl), JSON.stringify(walls));
  }

  async function upsertServerInternal(
    rawUrl: string,
    patch?: Partial<
      Pick<
        ServerInstanceRecord,
        'label' | 'lastConnectedAt' | 'lastHealthStatus' | 'serverVersion' | 'dashboardRole'
      >
    >
  ): Promise<ServerInstanceRecord> {
    const normalized = requireNormalizedServer(rawUrl);
    const servers = await readServers();
    const existing = servers.find((item) => item.baseUrl === normalized.baseUrl);
    const nextRecord: ServerInstanceRecord = {
      baseUrl: normalized.baseUrl,
      isPlainHttp: normalized.isPlainHttp,
      isPrivateNetwork: normalized.isPrivateNetwork,
      addedAt: existing?.addedAt ?? new Date().toISOString(),
      ...(existing?.label ? { label: existing.label } : {}),
      ...(existing?.lastConnectedAt ? { lastConnectedAt: existing.lastConnectedAt } : {}),
      ...(existing?.lastHealthStatus ? { lastHealthStatus: existing.lastHealthStatus } : {}),
      ...(existing?.serverVersion ? { serverVersion: existing.serverVersion } : {}),
      ...(existing?.dashboardRole ? { dashboardRole: existing.dashboardRole } : {}),
      ...patch,
    };
    const nextServers = [
      ...servers.filter((item) => item.baseUrl !== normalized.baseUrl),
      nextRecord,
    ];
    await writeServers(nextServers);
    return nextRecord;
  }

  async function signOutInstanceInternal(rawUrl: string): Promise<void> {
    const { baseUrl } = requireNormalizedServer(rawUrl);
    const [savedWalls, cachedIds] = await Promise.all([
      readSavedWalls(baseUrl),
      wallCache.listSessionIds(baseUrl),
    ]);

    const allSessionIds = new Set([
      ...savedWalls.map((wall) => wall.sessionId),
      ...cachedIds,
    ]);

    await Promise.all([
      secretStore.deleteItem(bearerSecretKey(baseUrl)),
      ...[...allSessionIds].map((sessionId) =>
        secretStore.deleteItem(organizerSecretKey(baseUrl, sessionId))
      ),
      writeSavedWalls(baseUrl, []),
      wallCache.clearInstance(baseUrl),
    ]);

    const servers = await readServers();
    const existing = servers.find((item) => item.baseUrl === baseUrl);
    if (existing?.dashboardRole !== undefined) {
      await writeServers(
        servers.map((item) => {
          if (item.baseUrl !== baseUrl) return item;
          const { dashboardRole: _removed, ...rest } = item;
          return rest;
        })
      );
    }
  }

  return {
    getDefaultServerUrl: () => DEFAULT_SERVER_URL,

    listServers: readServers,

    async getActiveServerUrl() {
      const saved = await keyValueStore.getItem(ACTIVE_SERVER_STORAGE_KEY);
      if (saved) {
        const normalized = normalizeServerBaseUrl(saved);
        if (normalized.ok) return normalized.baseUrl;
      }
      const servers = await readServers();
      return servers[0]?.baseUrl ?? DEFAULT_SERVER_URL;
    },

    async setActiveServerUrl(rawUrl) {
      const record = await upsertServerInternal(rawUrl);
      await keyValueStore.setItem(ACTIVE_SERVER_STORAGE_KEY, record.baseUrl);
      return record;
    },

    upsertServer: upsertServerInternal,

    async removeServer(rawUrl) {
      const { baseUrl } = requireNormalizedServer(rawUrl);
      await signOutInstanceInternal(baseUrl);
      const servers = await readServers();
      const remaining = servers.filter((item) => item.baseUrl !== baseUrl);
      const nextServers = remaining.length > 0 ? remaining : [defaultServerRecord()];
      await writeServers(nextServers);
      const active = await keyValueStore.getItem(ACTIVE_SERVER_STORAGE_KEY);
      if (active === baseUrl) {
        await keyValueStore.setItem(ACTIVE_SERVER_STORAGE_KEY, nextServers[0].baseUrl);
      }
    },

    async getBearerToken(rawUrl) {
      const { baseUrl } = requireNormalizedServer(rawUrl);
      return secretStore.getItem(bearerSecretKey(baseUrl));
    },

    async setBearerToken(rawUrl, token, role) {
      const { baseUrl } = requireNormalizedServer(rawUrl);
      await upsertServerInternal(baseUrl, role ? { dashboardRole: role } : undefined);
      await secretStore.setItem(bearerSecretKey(baseUrl), token);
    },

    async clearBearerToken(rawUrl) {
      const { baseUrl } = requireNormalizedServer(rawUrl);
      await secretStore.deleteItem(bearerSecretKey(baseUrl));
    },

    async listSavedWalls(rawUrl) {
      const { baseUrl } = requireNormalizedServer(rawUrl);
      return readSavedWalls(baseUrl);
    },

    async saveWall(rawUrl, wall) {
      const { baseUrl } = requireNormalizedServer(rawUrl);
      await upsertServerInternal(baseUrl);
      const trimmedToken = wall.adminToken?.trim();
      if (trimmedToken) {
        await secretStore.setItem(organizerSecretKey(baseUrl, wall.sessionId), trimmedToken);
      }
      const existing = await readSavedWalls(baseUrl);
      const prev = existing.find((item) => item.sessionId === wall.sessionId);
      const merged: SavedWallRecord = {
        sessionId: wall.sessionId,
        title: wall.title || prev?.title || wall.sessionId,
        seedColor: wall.seedColor || prev?.seedColor || '#4A3B8C',
        archivedAt: wall.archivedAt !== undefined ? wall.archivedAt : (prev?.archivedAt ?? null),
        lastVisitedAt: wall.lastVisitedAt ?? new Date().toISOString(),
      };
      const next = [merged, ...existing.filter((item) => item.sessionId !== wall.sessionId)].slice(
        0,
        MAX_SAVED_WALLS_PER_INSTANCE
      );
      await writeSavedWalls(baseUrl, next);
      return next;
    },

    async getOrganizerKey(rawUrl, sessionId) {
      const { baseUrl } = requireNormalizedServer(rawUrl);
      return secretStore.getItem(organizerSecretKey(baseUrl, sessionId));
    },

    async setOrganizerKey(rawUrl, sessionId, key) {
      const { baseUrl } = requireNormalizedServer(rawUrl);
      await secretStore.setItem(organizerSecretKey(baseUrl, sessionId), key);
    },

    async forgetWall(rawUrl, sessionId) {
      const { baseUrl } = requireNormalizedServer(rawUrl);
      const existing = await readSavedWalls(baseUrl);
      const next = existing.filter((item) => item.sessionId !== sessionId);
      await Promise.all([
        secretStore.deleteItem(organizerSecretKey(baseUrl, sessionId)),
        writeSavedWalls(baseUrl, next),
        wallCache.remove(baseUrl, sessionId),
      ]);
    },

    signOutInstance: signOutInstanceInternal,
  };
}
