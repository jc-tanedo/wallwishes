import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { OrganizerRequestError } from '@wallwishes/organizer-client';
import type { SessionAdmin } from '@wallwishes/types';
import {
  createInstanceApiClient,
  type DashboardAuthStatus,
  type DashboardLoginResult,
} from '@/lib/api-client';
import {
  createServerRegistry,
  DEFAULT_SERVER_URL,
  normalizeServerBaseUrl,
  parseAdminQrOrLink,
  probeServerHealth,
  type SavedWallRecord,
  type ServerInstanceRecord,
  type ServerProbeResult,
} from '@/lib/server-registry';
import { createExpoKeyValueStore, createExpoSecretStore } from '@/lib/storage-adapters';
import { createWallCache } from '@/lib/wall-cache';

export class ServerProbeError extends Error {
  readonly probe: ServerProbeResult;

  constructor(probe: ServerProbeResult) {
    super(probe.error || 'Server is not compatible with the WallWishes mobile app');
    this.probe = probe;
  }
}

interface AppStateContextValue {
  ready: boolean;
  activeServerUrl: string;
  activeServer: ServerInstanceRecord | undefined;
  servers: ServerInstanceRecord[];
  bearerToken: string | null;
  dashboardRole: 'organizer' | 'super-admin' | null;
  savedWallsByServer: Record<string, SavedWallRecord[]>;
  activeSavedWalls: SavedWallRecord[];
  probeByServer: Record<string, ServerProbeResult | undefined>;
  reloadState: () => Promise<void>;
  probeServer: (rawUrl: string) => Promise<ServerProbeResult>;
  selectServer: (
    rawUrl: string,
    options?: { skipProbe?: boolean }
  ) => Promise<{
    server: ServerInstanceRecord;
    probe?: ServerProbeResult;
    authStatus?: DashboardAuthStatus;
  }>;
  removeServer: (rawUrl: string) => Promise<void>;
  refreshAuthStatus: (serverUrl?: string) => Promise<DashboardAuthStatus | null>;
  loginDashboard: (password: string, serverUrl?: string) => Promise<DashboardLoginResult>;
  signOutInstance: (serverUrl?: string) => Promise<void>;
  pairWall: (input: {
    rawInput?: string;
    serverUrl?: string;
    sessionId?: string;
    adminToken?: string;
  }) => Promise<{
    serverUrl: string;
    session: SessionAdmin;
    adminToken?: string;
    authMethod: 'token' | 'super-admin';
  }>;
  rememberWall: (
    serverUrl: string,
    wall: {
      sessionId: string;
      title: string;
      seedColor: string;
      archivedAt?: string | null;
      adminToken?: string;
    }
  ) => Promise<void>;
  forgetWall: (serverUrl: string, sessionId: string) => Promise<void>;
  getOrganizerKey: (serverUrl: string, sessionId: string) => Promise<string | null>;
  getBearerToken: (serverUrl: string) => Promise<string | null>;
  getApiClient: (serverUrl?: string) => Promise<ReturnType<typeof createInstanceApiClient>>;
}

const AppStateContext = createContext<AppStateContextValue | null>(null);

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const registryRef = useRef(
    (() => {
      const keyValueStore = createExpoKeyValueStore();
      const secretStore = createExpoSecretStore();
      const wallCache = createWallCache(keyValueStore);
      return createServerRegistry({ secretStore, keyValueStore, wallCache });
    })()
  );

  const [ready, setReady] = useState(false);
  const [activeServerUrl, setActiveServerUrl] = useState(DEFAULT_SERVER_URL);
  const [servers, setServers] = useState<ServerInstanceRecord[]>([]);
  const [bearerToken, setBearerToken] = useState<string | null>(null);
  const [dashboardRole, setDashboardRole] = useState<'organizer' | 'super-admin' | null>(null);
  const [savedWallsByServer, setSavedWallsByServer] = useState<Record<string, SavedWallRecord[]>>({});
  const [probeByServer, setProbeByServer] = useState<Record<string, ServerProbeResult | undefined>>({});

  const reloadState = useCallback(async () => {
    const registry = registryRef.current;
    const [activeUrl, serverList] = await Promise.all([
      registry.getActiveServerUrl(),
      registry.listServers(),
    ]);
    const token = await registry.getBearerToken(activeUrl);
    const activeRecord = serverList.find((s) => s.baseUrl === activeUrl);

    const wallEntries = await Promise.all(
      serverList.map(async (server) => [
        server.baseUrl,
        await registry.listSavedWalls(server.baseUrl),
      ] as const)
    );

    setActiveServerUrl(activeUrl);
    setServers(serverList);
    setBearerToken(token);
    setDashboardRole(token ? (activeRecord?.dashboardRole ?? null) : null);
    setSavedWallsByServer(Object.fromEntries(wallEntries));
    setReady(true);
  }, []);

  const refreshAuthStatus = useCallback(
    async (serverUrl?: string): Promise<DashboardAuthStatus | null> => {
      const registry = registryRef.current;
      const targetUrl = serverUrl ?? (await registry.getActiveServerUrl());
      const token = await registry.getBearerToken(targetUrl);
      if (!token) {
        if (targetUrl === activeServerUrl) {
          setBearerToken(null);
          setDashboardRole(null);
        }
        return null;
      }

      const api = createInstanceApiClient(targetUrl, { bearerToken: token });
      const status = await api.checkDashboardAuth();
      if (status.authenticated && status.role) {
        await registry.upsertServer(targetUrl, {
          dashboardRole: status.role,
          lastConnectedAt: new Date().toISOString(),
        });
      } else {
        await registry.clearBearerToken(targetUrl);
        await registry.upsertServer(targetUrl, { dashboardRole: undefined });
      }
      await reloadState();
      return status;
    },
    [activeServerUrl, reloadState]
  );

  useEffect(() => {
    let active = true;
    void (async () => {
      await reloadState();
      if (!active) return;
      const token = await registryRef.current.getBearerToken(
        await registryRef.current.getActiveServerUrl()
      );
      if (token) {
        await refreshAuthStatus().catch(() => {});
      }
    })();
    return () => {
      active = false;
    };
  }, [reloadState, refreshAuthStatus]);

  const probeServer = useCallback(async (rawUrl: string): Promise<ServerProbeResult> => {
    const probe = await probeServerHealth(rawUrl);
    setProbeByServer((prev) => ({ ...prev, [probe.baseUrl]: probe }));
    if (probe.baseUrl) {
      const existing = (await registryRef.current.listServers()).find(
        (s) => s.baseUrl === probe.baseUrl
      );
      if (existing) {
        await registryRef.current.upsertServer(probe.baseUrl, {
          lastHealthStatus: probe.status,
          ...(probe.version ? { serverVersion: probe.version } : {}),
        });
        await reloadState();
      }
    }
    return probe;
  }, [reloadState]);

  const selectServer = useCallback(
    async (rawUrl: string, options?: { skipProbe?: boolean }) => {
      const normalized = normalizeServerBaseUrl(rawUrl);
      if (!normalized.ok) {
        throw new Error(normalized.error);
      }
      let probe: ServerProbeResult | undefined;
      if (!options?.skipProbe) {
        probe = await probeServer(normalized.baseUrl);
        if (probe.status !== 'ready') {
          throw new ServerProbeError(probe);
        }
      }
      const server = await registryRef.current.setActiveServerUrl(normalized.baseUrl);
      if (probe) {
        await registryRef.current.upsertServer(server.baseUrl, {
          lastHealthStatus: probe.status,
          ...(probe.version ? { serverVersion: probe.version } : {}),
        });
      }
      await reloadState();
      let authStatus: DashboardAuthStatus | undefined;
      const token = await registryRef.current.getBearerToken(server.baseUrl);
      if (token) {
        authStatus = (await refreshAuthStatus(server.baseUrl).catch(() => null)) ?? undefined;
      }
      return { server, probe, authStatus };
    },
    [probeServer, refreshAuthStatus, reloadState]
  );

  const removeServer = useCallback(
    async (rawUrl: string) => {
      await registryRef.current.removeServer(rawUrl);
      await reloadState();
    },
    [reloadState]
  );

  const loginDashboard = useCallback(
    async (password: string, serverUrl?: string): Promise<DashboardLoginResult> => {
      const registry = registryRef.current;
      const targetRaw = serverUrl ?? activeServerUrl;
      const normalized = normalizeServerBaseUrl(targetRaw);
      if (!normalized.ok) throw new Error(normalized.error);

      const probe = await probeServer(normalized.baseUrl);
      if (probe.status !== 'ready') {
        throw new ServerProbeError(probe);
      }

      const api = createInstanceApiClient(normalized.baseUrl);
      const login = await api.loginDashboard(password);

      await registry.setActiveServerUrl(normalized.baseUrl);
      await registry.setBearerToken(normalized.baseUrl, login.token, login.role);
      await registry.upsertServer(normalized.baseUrl, {
        lastConnectedAt: new Date().toISOString(),
        lastHealthStatus: probe.status,
        ...(probe.version ? { serverVersion: probe.version } : {}),
        dashboardRole: login.role,
      });
      await reloadState();
      return login;
    },
    [activeServerUrl, probeServer, reloadState]
  );

  const signOutInstance = useCallback(
    async (serverUrl?: string) => {
      const targetUrl = serverUrl ?? activeServerUrl;
      const registry = registryRef.current;
      const token = await registry.getBearerToken(targetUrl);
      if (token) {
        const api = createInstanceApiClient(targetUrl, { bearerToken: token });
        await api.logoutDashboard().catch(() => {});
      }
      await registry.signOutInstance(targetUrl);
      await reloadState();
    },
    [activeServerUrl, reloadState]
  );

  const pairWall = useCallback(
    async (input: {
      rawInput?: string;
      serverUrl?: string;
      sessionId?: string;
      adminToken?: string;
    }) => {
      const registry = registryRef.current;
      let targetSessionId = input.sessionId?.trim().toLowerCase() ?? '';
      let targetToken = input.adminToken?.trim() ?? '';
      let targetServerUrl = input.serverUrl?.trim() ?? '';

      if (input.rawInput) {
        const parsed = parseAdminQrOrLink(input.rawInput);
        if (!parsed) {
          throw new Error('Could not recognize a valid WallWishes session link or ID');
        }
        targetSessionId = parsed.sessionId;
        if (parsed.adminToken) targetToken = parsed.adminToken;
        if (parsed.baseUrl) targetServerUrl = parsed.baseUrl;
      }

      if (!targetSessionId) {
        throw new Error('Session ID is required');
      }

      const resolvedServerRaw = targetServerUrl || activeServerUrl;
      const normalized = normalizeServerBaseUrl(resolvedServerRaw);
      if (!normalized.ok) {
        throw new Error(normalized.error);
      }

      const probe = await probeServer(normalized.baseUrl);
      if (probe.status !== 'ready') {
        throw new ServerProbeError(probe);
      }

      const tokenToTry =
        targetToken || (await registry.getOrganizerKey(normalized.baseUrl, targetSessionId)) || '';
      const serverBearer = await registry.getBearerToken(normalized.baseUrl);
      const api = createInstanceApiClient(normalized.baseUrl, { bearerToken: serverBearer });

      const verified = await api.organizer(targetSessionId, tokenToTry).verify();
      await registry.setActiveServerUrl(normalized.baseUrl);
      await registry.upsertServer(normalized.baseUrl, {
        lastConnectedAt: new Date().toISOString(),
        lastHealthStatus: probe.status,
        ...(probe.version ? { serverVersion: probe.version } : {}),
      });
      await registry.saveWall(normalized.baseUrl, {
        sessionId: verified.session.id,
        title: verified.session.title,
        seedColor: verified.session.seed_color,
        archivedAt: verified.session.archived_at,
        ...(verified.authMethod === 'token' && tokenToTry ? { adminToken: tokenToTry } : {}),
      });
      await reloadState();

      return {
        serverUrl: normalized.baseUrl,
        session: verified.session,
        ...(verified.authMethod === 'token' && tokenToTry ? { adminToken: tokenToTry } : {}),
        authMethod: verified.authMethod,
      };
    },
    [activeServerUrl, probeServer, reloadState]
  );

  const rememberWall = useCallback(
    async (
      serverUrl: string,
      wall: {
        sessionId: string;
        title: string;
        seedColor: string;
        archivedAt?: string | null;
        adminToken?: string;
      }
    ) => {
      await registryRef.current.saveWall(serverUrl, wall);
      await reloadState();
    },
    [reloadState]
  );

  const forgetWall = useCallback(
    async (serverUrl: string, sessionId: string) => {
      await registryRef.current.forgetWall(serverUrl, sessionId);
      await reloadState();
    },
    [reloadState]
  );

  const getOrganizerKey = useCallback(
    (serverUrl: string, sessionId: string) =>
      registryRef.current.getOrganizerKey(serverUrl, sessionId),
    []
  );

  const getBearerToken = useCallback(
    (serverUrl: string) => registryRef.current.getBearerToken(serverUrl),
    []
  );

  const getApiClient = useCallback(
    async (serverUrl?: string) => {
      const targetUrl = serverUrl ?? activeServerUrl;
      const token = await registryRef.current.getBearerToken(targetUrl);
      return createInstanceApiClient(targetUrl, {
        getBearerToken: () => registryRef.current.getBearerToken(targetUrl),
        bearerToken: token,
      });
    },
    [activeServerUrl]
  );

  const activeServer = useMemo(
    () => servers.find((s) => s.baseUrl === activeServerUrl),
    [servers, activeServerUrl]
  );

  const activeSavedWalls = useMemo(
    () => savedWallsByServer[activeServerUrl] ?? [],
    [savedWallsByServer, activeServerUrl]
  );

  const value = useMemo<AppStateContextValue>(
    () => ({
      ready,
      activeServerUrl,
      activeServer,
      servers,
      bearerToken,
      dashboardRole,
      savedWallsByServer,
      activeSavedWalls,
      probeByServer,
      reloadState,
      probeServer,
      selectServer,
      removeServer,
      refreshAuthStatus,
      loginDashboard,
      signOutInstance,
      pairWall,
      rememberWall,
      forgetWall,
      getOrganizerKey,
      getBearerToken,
      getApiClient,
    }),
    [
      ready,
      activeServerUrl,
      activeServer,
      servers,
      bearerToken,
      dashboardRole,
      savedWallsByServer,
      activeSavedWalls,
      probeByServer,
      reloadState,
      probeServer,
      selectServer,
      removeServer,
      refreshAuthStatus,
      loginDashboard,
      signOutInstance,
      pairWall,
      rememberWall,
      forgetWall,
      getOrganizerKey,
      getBearerToken,
      getApiClient,
    ]
  );

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

export function useAppState(): AppStateContextValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) {
    throw new Error('useAppState must be used inside AppStateProvider');
  }
  return ctx;
}

export { OrganizerRequestError };
