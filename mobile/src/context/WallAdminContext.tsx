import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { createAdminController } from '@wallwishes/live-session/admin';
import type { ConnectionStatus } from '@wallwishes/live-session/runtime';
import { OrganizerRequestError } from '@wallwishes/organizer-client';
import {
  DEFAULT_KIOSK_CONFIG,
  normalizeFieldsConfig,
  type KioskConfig,
  type PledgeRecord,
  type SessionAdmin,
  type SessionPublic,
} from '@wallwishes/types';
import { useAppState } from '@/context/AppStateContext';
import { useSnackbar } from '@/context/SnackbarContext';
import { useAppTheme } from '@/context/ThemeContext';
import { saveAndShareFile } from '@/lib/file-export';
import { createMobileSseTransport } from '@/lib/sse-client';
import { createExpoKeyValueStore } from '@/lib/storage-adapters';
import { createWallCache, detectNewPendingPledges } from '@/lib/wall-cache';

const PENDING_ALERTS_KEY = 'wallwishes:pending-alerts-enabled:v1';

const EXPORT_FILE_META: Record<string, { mimeType: string; UTI: string }> = {
  csv: { mimeType: 'text/csv', UTI: 'public.comma-separated-values-text' },
  xlsx: {
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    UTI: 'org.openxmlformats.spreadsheetml.sheet',
  },
  'xlsx-images': {
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    UTI: 'org.openxmlformats.spreadsheetml.sheet',
  },
  zip: { mimeType: 'application/zip', UTI: 'public.zip-archive' },
  'poster-svg': { mimeType: 'image/svg+xml', UTI: 'public.svg-image' },
  'poster-png': { mimeType: 'image/png', UTI: 'public.png' },
  'poster-pdf': { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' },
};

function normalizeCachedSession(raw: SessionPublic | SessionAdmin): SessionAdmin {
  const rawKiosk = raw.kiosk_config;
  const kioskConfig: KioskConfig =
    rawKiosk && 'unlock_pin' in rawKiosk
      ? rawKiosk
      : {
          ...rawKiosk,
          lock_enabled: Boolean(rawKiosk?.lock_enabled),
          unlock_pin: '',
          attract_enabled: Boolean(rawKiosk?.attract_enabled),
          attract_idle_seconds:
            rawKiosk?.attract_idle_seconds ?? DEFAULT_KIOSK_CONFIG.attract_idle_seconds,
          attract_headline: rawKiosk?.attract_headline ?? DEFAULT_KIOSK_CONFIG.attract_headline,
          attract_subtext: rawKiosk?.attract_subtext ?? DEFAULT_KIOSK_CONFIG.attract_subtext,
        };

  return {
    ...raw,
    kiosk_config: kioskConfig,
    fields_config: normalizeFieldsConfig(raw.fields_config),
  };
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof OrganizerRequestError) {
    return error.message;
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export interface WallAdminContextValue {
  sessionId: string;
  serverUrl: string;
  organizerKey: string | null;
  bearerToken: string | null;
  session: SessionAdmin | null;
  pledges: PledgeRecord[];
  access: 'active' | 'revoked' | 'missing';
  connectionStatus: ConnectionStatus;
  cachedAt: string | null;
  loading: boolean;
  savingSettings: boolean;
  pendingAlertsEnabled: boolean;
  setPendingAlertsEnabled: (enabled: boolean) => void;
  resync: () => Promise<void>;
  toggleVisibility: (pledge: PledgeRecord, visible: boolean) => Promise<void>;
  moderatePledge: (pledge: PledgeRecord, status: 'approved' | 'rejected') => Promise<void>;
  editPledgeDetails: (
    pledgeId: string,
    patch: { name?: string; organization?: string | null }
  ) => Promise<boolean>;
  spotlightPledge: (pledge: PledgeRecord) => Promise<void>;
  deletePledge: (pledge: PledgeRecord) => Promise<boolean>;
  downloadSignatureSvg: (pledge: PledgeRecord) => Promise<void>;
  saveSessionSettings: (
    patch: Record<string, unknown>,
    successMessage: string
  ) => Promise<SessionAdmin | null>;
  deleteSession: (confirmation: string) => Promise<boolean>;
  exportFile: (format: string, extra?: Record<string, string>) => Promise<void>;
  downloadAccessCard: () => Promise<void>;
}

const WallAdminContext = createContext<WallAdminContextValue | null>(null);

export function WallAdminProvider({
  sessionId,
  serverUrl,
  children,
}: {
  sessionId: string;
  serverUrl: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const { show } = useSnackbar();
  const { setSeedColor, resetSeedColor } = useAppTheme();
  const { getOrganizerKey, getBearerToken, getApiClient, rememberWall, forgetWall } = useAppState();

  const kvStoreRef = useRef(createExpoKeyValueStore());
  const wallCacheRef = useRef(createWallCache(kvStoreRef.current));

  const [credentialsReady, setCredentialsReady] = useState(false);
  const [organizerKey, setOrganizerKey] = useState<string | null>(null);
  const [bearerToken, setBearerToken] = useState<string | null>(null);

  const [session, setSession] = useState<SessionAdmin | null>(null);
  const [pledges, setPledges] = useState<PledgeRecord[]>([]);
  const [access, setAccess] = useState<'active' | 'revoked' | 'missing'>('active');
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('connecting');
  const [cachedAt, setCachedAt] = useState<string | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [pendingAlertsEnabled, setPendingAlertsEnabledState] = useState(true);

  const pendingAlertsEnabledRef = useRef(true);
  const connectionStatusRef = useRef<ConnectionStatus>('connecting');
  const sessionRef = useRef<SessionAdmin | null>(null);
  const pledgesRef = useRef<PledgeRecord[]>([]);
  const previousPledgesRef = useRef<PledgeRecord[] | null>(null);
  const lastLiveDataRef = useRef<{ session: SessionAdmin; pledges: PledgeRecord[] } | null>(null);
  const stopControllerRef = useRef<(() => void) | null>(null);
  const appStateRef = useRef<string>(AppState.currentState ?? 'active');

  connectionStatusRef.current = connectionStatus;
  sessionRef.current = session;
  pledgesRef.current = pledges;

  useEffect(() => {
    let active = true;
    void kvStoreRef.current
      .getItem(PENDING_ALERTS_KEY)
      .then((stored) => {
        if (!active) return;
        const enabled = stored !== 'false';
        pendingAlertsEnabledRef.current = enabled;
        setPendingAlertsEnabledState(enabled);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const setPendingAlertsEnabled = useCallback((enabled: boolean) => {
    pendingAlertsEnabledRef.current = enabled;
    setPendingAlertsEnabledState(enabled);
    void kvStoreRef.current.setItem(PENDING_ALERTS_KEY, enabled ? 'true' : 'false').catch(() => {});
  }, []);

  useEffect(() => {
    let cancelled = false;
    setCredentialsReady(false);
    setOrganizerKey(null);
    setBearerToken(null);
    setSession(null);
    setPledges([]);
    setCachedAt(null);
    setAccess('active');
    setConnectionStatus('connecting');
    previousPledgesRef.current = null;
    lastLiveDataRef.current = null;

    if (!sessionId || !serverUrl) {
      setAccess('missing');
      setCredentialsReady(true);
      return;
    }

    void Promise.all([
      getOrganizerKey(serverUrl, sessionId).catch(() => null),
      getBearerToken(serverUrl).catch(() => null),
      wallCacheRef.current.load(serverUrl, sessionId).catch(() => null),
    ]).then(([loadedKey, loadedBearer, cached]) => {
      if (cancelled) return;
      if (cached) {
        setSession(normalizeCachedSession(cached.session));
        setPledges(cached.pledges);
        setCachedAt(cached.cachedAt);
      }
      setOrganizerKey(loadedKey);
      setBearerToken(loadedBearer);
      setCredentialsReady(true);
    });

    return () => {
      cancelled = true;
    };
  }, [serverUrl, sessionId, getOrganizerKey, getBearerToken]);

  useEffect(() => {
    if (session?.seed_color) {
      setSeedColor(session.seed_color);
    }
  }, [session?.seed_color, setSeedColor]);

  useEffect(() => {
    return () => {
      resetSeedColor();
    };
  }, [resetSeedColor]);

  const controller = useMemo(() => {
    if (!credentialsReady || !sessionId || !serverUrl) return null;

    const transport = createMobileSseTransport({
      baseUrl: serverUrl,
      adminToken: organizerKey || undefined,
      getAuthHeaders: async (): Promise<Record<string, string>> => {
        const token = await getBearerToken(serverUrl);
        return token ? { Authorization: `Bearer ${token}` } : {};
      },
    });

    return createAdminController(sessionId, organizerKey ?? '', {
      transport,
      storage: {
        getTheme: () => null,
        setTheme: () => {},
      },
      clock: {
        now: Date.now,
        schedule: (delay, run) => {
          const timer = setTimeout(run, delay);
          return () => clearTimeout(timer);
        },
      },
    });
  }, [credentialsReady, serverUrl, sessionId, organizerKey, getBearerToken]);

  useEffect(() => {
    if (!controller) return;

    const syncSnapshot = () => {
      const snap = controller.getSnapshot();
      setAccess(snap.access);
      setConnectionStatus(snap.connectionStatus);

      if (snap.data && snap.data !== lastLiveDataRef.current) {
        lastLiveDataRef.current = snap.data;
        const nextSession = snap.data.session;
        const nextPledges = snap.data.pledges;

        const newPending = detectNewPendingPledges(previousPledgesRef.current, nextPledges);
        previousPledgesRef.current = nextPledges;

        setSession(nextSession);
        setPledges(nextPledges);

        void wallCacheRef.current
          .save(serverUrl, sessionId, { session: nextSession, pledges: nextPledges })
          .then((saved) => setCachedAt(saved.cachedAt))
          .catch(() => {});

        void rememberWall(serverUrl, {
          sessionId: nextSession.id,
          title: nextSession.title,
          seedColor: nextSession.seed_color,
          archivedAt: nextSession.archived_at,
        }).catch(() => {});

        if (newPending.length > 0 && pendingAlertsEnabledRef.current) {
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
          show(`${newPending.length} new pledge(s) waiting for approval`);
        }
      }
    };

    const unsubscribe = controller.subscribe(syncSnapshot);
    stopControllerRef.current = controller.start();
    syncSnapshot();

    return () => {
      unsubscribe();
      stopControllerRef.current?.();
      stopControllerRef.current = null;
    };
  }, [controller, serverUrl, sessionId, rememberWall, show]);

  useEffect(() => {
    if (!controller) return;
    const subscription = AppState.addEventListener('change', (nextState) => {
      const prevState = appStateRef.current;
      appStateRef.current = nextState;
      if (prevState !== 'active' && nextState === 'active') {
        stopControllerRef.current?.();
        stopControllerRef.current = controller.start();
      }
    });
    return () => {
      subscription.remove();
    };
  }, [controller]);

  const getClient = useCallback(async () => {
    const api = await getApiClient(serverUrl);
    return api.organizer(sessionId, organizerKey ?? '');
  }, [getApiClient, serverUrl, sessionId, organizerKey]);

  const requireLiveConnection = useCallback((): boolean => {
    if (connectionStatusRef.current === 'live') {
      return true;
    }
    show('Wait until connection is live to save changes');
    return false;
  }, [show]);

  const resync = useCallback(async () => {
    if (!controller) return;
    if (connectionStatusRef.current !== 'live') {
      stopControllerRef.current?.();
      stopControllerRef.current = controller.start();
      return;
    }
    await controller.actions.resync();
  }, [controller]);

  const updateLocalPledges = useCallback(
    (updater: (prev: PledgeRecord[]) => PledgeRecord[]) => {
      const next = updater(pledgesRef.current);
      pledgesRef.current = next;
      setPledges(next);
      if (sessionRef.current) {
        void wallCacheRef.current
          .save(serverUrl, sessionId, { session: sessionRef.current, pledges: next })
          .then((saved) => setCachedAt(saved.cachedAt))
          .catch(() => {});
      }
    },
    [serverUrl, sessionId]
  );

  const toggleVisibility = useCallback(
    async (pledge: PledgeRecord, visible: boolean) => {
      if (!requireLiveConnection()) return;
      try {
        const client = await getClient();
        const data = await client.updatePledge(pledge.id, {
          is_hidden: !visible,
          ...(visible && pledge.moderation_status !== 'approved'
            ? { moderation_status: 'approved' as const }
            : {}),
        });
        updateLocalPledges((prev) =>
          prev.map((item) => (item.id === pledge.id ? data.pledge : item))
        );
        void controller?.actions.resync();
        show(!visible ? 'Hidden from showcase wall' : 'Visible on showcase wall');
      } catch (error) {
        show(getErrorMessage(error, 'Network error updating pledge'));
      }
    },
    [requireLiveConnection, getClient, updateLocalPledges, controller, show]
  );

  const moderatePledge = useCallback(
    async (pledge: PledgeRecord, status: 'approved' | 'rejected') => {
      if (!requireLiveConnection()) return;
      try {
        const client = await getClient();
        const data = await client.updatePledge(pledge.id, {
          moderation_status: status,
          is_hidden: status !== 'approved',
        });
        updateLocalPledges((prev) =>
          prev.map((item) => (item.id === pledge.id ? data.pledge : item))
        );
        void controller?.actions.resync();
        show(
          status === 'approved'
            ? 'Approved & spotlighted on big screen'
            : 'Rejected and kept hidden'
        );
      } catch (error) {
        show(getErrorMessage(error, 'Network error moderating pledge'));
      }
    },
    [requireLiveConnection, getClient, updateLocalPledges, controller, show]
  );

  const editPledgeDetails = useCallback(
    async (
      pledgeId: string,
      patch: { name?: string; organization?: string | null }
    ): Promise<boolean> => {
      if (!requireLiveConnection()) return false;
      try {
        const client = await getClient();
        const data = await client.updatePledge(pledgeId, patch);
        updateLocalPledges((prev) =>
          prev.map((item) => (item.id === pledgeId ? data.pledge : item))
        );
        void controller?.actions.resync();
        show('Pledge details updated');
        return true;
      } catch (error) {
        show(getErrorMessage(error, 'Network error updating pledge'));
        return false;
      }
    },
    [requireLiveConnection, getClient, updateLocalPledges, controller, show]
  );

  const spotlightPledge = useCallback(
    async (pledge: PledgeRecord) => {
      if (!requireLiveConnection()) return;
      try {
        const client = await getClient();
        await client.spotlight(pledge.id);
        show(`Spotlighted ${pledge.name || 'pledge'} on the big screen`);
      } catch (error) {
        show(getErrorMessage(error, 'Network error triggering spotlight'));
      }
    },
    [requireLiveConnection, getClient, show]
  );

  const deletePledge = useCallback(
    async (pledge: PledgeRecord): Promise<boolean> => {
      if (!requireLiveConnection()) return false;
      try {
        const client = await getClient();
        await client.deletePledge(pledge.id);
        updateLocalPledges((prev) => prev.filter((item) => item.id !== pledge.id));
        void controller?.actions.resync();
        show(`Deleted pledge from ${pledge.name || 'unnamed signer'}`);
        return true;
      } catch (error) {
        show(getErrorMessage(error, 'Network error deleting pledge'));
        return false;
      }
    },
    [requireLiveConnection, getClient, updateLocalPledges, controller, show]
  );

  const downloadSignatureSvg = useCallback(
    async (pledge: PledgeRecord) => {
      try {
        const client = await getClient();
        const { blob, filename } = await (pledge.review_text ? client.artwork(pledge.id) : client.signature(pledge.id));
        const result = await saveAndShareFile({
          data: blob,
          filename,
          mimeType: 'image/svg+xml',
          UTI: 'public.svg-image',
          dialogTitle: `${pledge.name || (pledge.review_text ? 'Review' : 'Signature')} SVG`,
        });
        if (!result.shared) {
          show(`Saved ${filename}`);
        }
      } catch (error) {
        show(getErrorMessage(error, pledge.review_text ? 'Could not download the review' : 'Could not download the signature'));
      }
    },
    [getClient, show]
  );

  const saveSessionSettings = useCallback(
    async (
      patch: Record<string, unknown>,
      successMessage: string
    ): Promise<SessionAdmin | null> => {
      if (!requireLiveConnection()) return null;
      if (savingSettings) return null;
      setSavingSettings(true);
      try {
        const client = await getClient();
        const { session: updated } = await client.updateSession(patch);
        sessionRef.current = updated;
        setSession(updated);
        setSeedColor(updated.seed_color);

        void wallCacheRef.current
          .save(serverUrl, sessionId, { session: updated, pledges: pledgesRef.current })
          .then((saved) => setCachedAt(saved.cachedAt))
          .catch(() => {});

        void rememberWall(serverUrl, {
          sessionId: updated.id,
          title: updated.title,
          seedColor: updated.seed_color,
          archivedAt: updated.archived_at,
        }).catch(() => {});

        show(successMessage);
        return updated;
      } catch (error) {
        show(getErrorMessage(error, 'Network error saving settings'));
        return null;
      } finally {
        setSavingSettings(false);
      }
    },
    [
      requireLiveConnection,
      savingSettings,
      getClient,
      setSeedColor,
      serverUrl,
      sessionId,
      rememberWall,
      show,
    ]
  );

  const deleteSession = useCallback(async (confirmation: string): Promise<boolean> => {
    if (!requireLiveConnection()) return false;
    try {
      const client = await getClient();
      await client.deleteSession(confirmation);
      await forgetWall(serverUrl, sessionId);
      show('Session deleted');
      router.replace('/walls');
      return true;
    } catch (error) {
      show(getErrorMessage(error, 'Network error deleting session'));
      return false;
    }
  }, [requireLiveConnection, getClient, forgetWall, serverUrl, sessionId, show, router]);

  const exportFile = useCallback(
    async (format: string, extra?: Record<string, string>) => {
      try {
        const client = await getClient();
        const { blob, filename } = await client.export(format, extra);
        const meta = EXPORT_FILE_META[format];
        const result = await saveAndShareFile({
          data: blob,
          filename,
          mimeType: meta?.mimeType ?? (blob.type || 'application/octet-stream'),
          UTI: meta?.UTI,
          dialogTitle: filename,
        });
        show(result.shared ? `Exported ${filename}` : `Saved ${filename}`);
      } catch (error) {
        show(getErrorMessage(error, 'Network error generating export'));
      }
    },
    [getClient, show]
  );

  const downloadAccessCard = useCallback(async () => {
    if (!organizerKey) {
      show('Organizer key required to generate an access card');
      return;
    }
    try {
      const client = await getClient();
      const { blob, filename } = await client.accessCard(serverUrl);
      const result = await saveAndShareFile({
        data: blob,
        filename,
        mimeType: 'image/png',
        UTI: 'public.png',
        dialogTitle: 'Session Access Card (PNG)',
      });
      if (!result.shared) {
        show(`Saved ${filename}`);
      }
    } catch (error) {
      show(getErrorMessage(error, 'Could not download Session access card'));
    }
  }, [organizerKey, getClient, serverUrl, show]);

  const loading =
    !credentialsReady || (!session && access === 'active' && connectionStatus === 'connecting');

  const value = useMemo<WallAdminContextValue>(
    () => ({
      sessionId,
      serverUrl,
      organizerKey,
      bearerToken,
      session,
      pledges,
      access,
      connectionStatus,
      cachedAt,
      loading,
      savingSettings,
      pendingAlertsEnabled,
      setPendingAlertsEnabled,
      resync,
      toggleVisibility,
      moderatePledge,
      editPledgeDetails,
      spotlightPledge,
      deletePledge,
      downloadSignatureSvg,
      saveSessionSettings,
      deleteSession,
      exportFile,
      downloadAccessCard,
    }),
    [
      sessionId,
      serverUrl,
      organizerKey,
      bearerToken,
      session,
      pledges,
      access,
      connectionStatus,
      cachedAt,
      loading,
      savingSettings,
      pendingAlertsEnabled,
      setPendingAlertsEnabled,
      resync,
      toggleVisibility,
      moderatePledge,
      editPledgeDetails,
      spotlightPledge,
      deletePledge,
      downloadSignatureSvg,
      saveSessionSettings,
      deleteSession,
      exportFile,
      downloadAccessCard,
    ]
  );

  return <WallAdminContext.Provider value={value}>{children}</WallAdminContext.Provider>;
}

export function useWallAdmin(): WallAdminContextValue {
  const ctx = useContext(WallAdminContext);
  if (!ctx) {
    throw new Error('useWallAdmin must be used inside WallAdminProvider');
  }
  return ctx;
}
