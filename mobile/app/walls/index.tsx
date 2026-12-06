import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import {
  AlertCircle,
  AlertTriangle,
  Archive,
  ArchiveRestore,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Globe,
  HelpCircle,
  KeyRound,
  LogOut,
  Moon,
  PenLine,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Server,
  Shield,
  Smartphone,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react-native';
import {
  sessionBackupSchema,
  type SessionAdmin,
  type SessionSummary,
} from '@wallwishes/types';
import { ServerProbeError, useAppState } from '@/context/AppStateContext';
import { useSnackbar } from '@/context/SnackbarContext';
import { FONTS, useAppTheme } from '@/context/ThemeContext';
import { M3Button } from '@/components/ui/M3Button';
import { M3Card } from '@/components/ui/M3Card';
import { M3Dialog } from '@/components/ui/M3Dialog';
import { M3IconButton } from '@/components/ui/M3IconButton';
import { M3SegmentedButtons } from '@/components/ui/M3SegmentedButtons';
import { M3TextField } from '@/components/ui/M3TextField';
import { SessionAccessModal } from '@/components/ui/SessionAccessModal';
import { saveAndShareFile } from '@/lib/file-export';
import {
  DEFAULT_SERVER_URL,
  type SavedWallRecord,
  type ServerInstanceRecord,
} from '@/lib/server-registry';

const MAX_BACKUP_BYTES = 25 * 1024 * 1024;

type SessionFilter = 'all' | 'active' | 'archived';

function compactServerLabel(rawUrl: string): string {
  return rawUrl.replace(/^https?:\/\//i, '');
}

function formatVisitDate(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return 'Recently';
  return dt.toLocaleDateString();
}

export default function WallsHubScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { palette, resolvedMode, preference, cyclePreference } = useAppTheme();
  const { show } = useSnackbar();
  const {
    ready,
    activeServerUrl,
    activeServer,
    servers,
    bearerToken,
    dashboardRole,
    savedWallsByServer,
    activeSavedWalls,
    probeByServer,
    refreshAuthStatus,
    selectServer,
    removeServer,
    signOutInstance,
    rememberWall,
    forgetWall,
    getApiClient,
  } = useAppState();

  const [refreshing, setRefreshing] = useState(false);
  const [managedSessions, setManagedSessions] = useState<SessionSummary[] | null>(null);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [sessionsError, setSessionsError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<SessionFilter>('all');
  const [busySessionAction, setBusySessionAction] = useState<string | null>(null);

  const [otherInstancesOpen, setOtherInstancesOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [switchingUrl, setSwitchingUrl] = useState<string | null>(null);
  const [switcherError, setSwitcherError] = useState<{ url: string; message: string; canSkipProbe: boolean } | null>(null);
  const [removeServerTarget, setRemoveServerTarget] = useState<ServerInstanceRecord | null>(null);

  const [signOutDialogOpen, setSignOutDialogOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const [rotateTarget, setRotateTarget] = useState<SessionSummary | null>(null);
  const [forgetTarget, setForgetTarget] = useState<{ serverUrl: string; wall: SavedWallRecord } | null>(null);

  const [accessModal, setAccessModal] = useState<{
    session: SessionAdmin;
    adminToken: string;
  } | null>(null);

  const loadManagedSessions = useCallback(async () => {
    if (dashboardRole !== 'super-admin') {
      setManagedSessions(null);
      setSessionsError(null);
      return;
    }
    setSessionsLoading(true);
    setSessionsError(null);
    try {
      const api = await getApiClient(activeServerUrl);
      const data = await api.listManagedSessions();
      setManagedSessions(data.sessions);
    } catch (error) {
      setSessionsError(
        error instanceof Error ? error.message : 'Could not load server sessions'
      );
    } finally {
      setSessionsLoading(false);
    }
  }, [activeServerUrl, dashboardRole, getApiClient]);

  useFocusEffect(
    useCallback(() => {
      if (!ready) return;
      if (dashboardRole === 'super-admin') {
        void loadManagedSessions();
      }
    }, [dashboardRole, loadManagedSessions, ready])
  );

  useEffect(() => {
    if (!ready) return;
    if (dashboardRole === 'super-admin') {
      void loadManagedSessions();
    } else {
      setManagedSessions(null);
      setSessionsError(null);
    }
  }, [activeServerUrl, dashboardRole, loadManagedSessions, ready]);

  const handlePullRefresh = async () => {
    setRefreshing(true);
    try {
      if (bearerToken) {
        await refreshAuthStatus(activeServerUrl).catch(() => {});
      }
      if (dashboardRole === 'super-admin') {
        await loadManagedSessions();
      }
    } finally {
      setRefreshing(false);
    }
  };

  const filteredSessions = useMemo(() => {
    if (!managedSessions) return [];
    const term = searchQuery.trim().toLowerCase();
    return managedSessions.filter((session) => {
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'archived' ? Boolean(session.archived_at) : !session.archived_at);
      if (!matchesStatus) return false;
      if (!term) return true;
      return (
        session.title.toLowerCase().includes(term) ||
        session.id.toLowerCase().includes(term)
      );
    });
  }, [managedSessions, searchQuery, statusFilter]);

  const otherServerWalls = useMemo(() => {
    return servers
      .filter((s) => s.baseUrl !== activeServerUrl)
      .map((s) => ({
        server: s,
        walls: savedWallsByServer[s.baseUrl] ?? [],
      }))
      .filter((entry) => entry.walls.length > 0);
  }, [activeServerUrl, savedWallsByServer, servers]);

  const isPlainHttp =
    probeByServer[activeServerUrl]?.isPlainHttp ??
    activeServer?.isPlainHttp ??
    activeServerUrl.startsWith('http://');

  const amberBg = resolvedMode === 'dark' ? '#3B2B08' : '#FEF3C7';
  const amberBorder = resolvedMode === 'dark' ? '#854D0E' : '#F59E0B';
  const amberFg = resolvedMode === 'dark' ? '#FDE68A' : '#78350F';

  const ThemeIcon =
    preference === 'light' ? Sun : preference === 'dark' ? Moon : Smartphone;

  const openAdminConsole = (sessionId: string, serverUrl: string = activeServerUrl) => {
    router.push({
      pathname: '/walls/[sessionId]',
      params: { sessionId, serverUrl },
    });
  };

  const handleImportBackup = async () => {
    if (busySessionAction) return;
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: ['application/json', '*/*'],
        copyToCacheDirectory: true,
      });
      if (picked.canceled || !picked.assets?.[0]) return;

      const asset = picked.assets[0];
      if (typeof asset.size === 'number' && asset.size > MAX_BACKUP_BYTES) {
        show('Backup file exceeds the 25 MB limit.');
        return;
      }

      setBusySessionAction('import');
      const rawText = asset.file
        ? await asset.file.text()
        : await new File(asset.uri).text();

      if (rawText.length > MAX_BACKUP_BYTES) {
        show('Backup file exceeds the 25 MB limit.');
        return;
      }

      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(rawText);
      } catch {
        show('Selected file is not valid JSON.');
        return;
      }

      const validated = sessionBackupSchema.safeParse(parsedJson);
      if (!validated.success) {
        show(validated.error.issues[0]?.message || 'Invalid WallWishes backup file format.');
        return;
      }

      const api = await getApiClient(activeServerUrl);
      const created = await api.importSessionBackup(validated.data);
      await rememberWall(activeServerUrl, {
        sessionId: created.session.id,
        title: created.session.title,
        seedColor: created.session.seed_color,
        archivedAt: created.session.archived_at,
        adminToken: created.adminToken,
      });
      await loadManagedSessions();
      setAccessModal({
        session: created.session,
        adminToken: created.adminToken,
      });
      show('Backup loaded as a new session');
    } catch (error) {
      show(error instanceof Error ? error.message : 'Could not import backup');
    } finally {
      setBusySessionAction(null);
    }
  };

  const handleConfirmRotate = async () => {
    const target = rotateTarget;
    if (!target || busySessionAction) return;
    setRotateTarget(null);
    setBusySessionAction(`rotate:${target.id}`);
    try {
      const api = await getApiClient(activeServerUrl);
      const rotated = await api.rotateOrganizerKey(target.id);
      await rememberWall(activeServerUrl, {
        sessionId: rotated.session.id,
        title: rotated.session.title,
        seedColor: rotated.session.seed_color,
        archivedAt: rotated.session.archived_at,
        adminToken: rotated.adminToken,
      });
      setAccessModal({
        session: rotated.session,
        adminToken: rotated.adminToken,
      });
      show('New Organizer Key generated — previous key invalidated');
    } catch (error) {
      show(error instanceof Error ? error.message : 'Could not reset admin key');
    } finally {
      setBusySessionAction(null);
    }
  };

  const handleExportBackup = async (session: SessionSummary) => {
    if (busySessionAction) return;
    setBusySessionAction(`export:${session.id}`);
    try {
      const api = await getApiClient(activeServerUrl);
      const { blob, filename } = await api.exportSessionBackup(session.id);
      await saveAndShareFile({
        data: blob,
        filename,
        mimeType: 'application/json',
        dialogTitle: `Backup · ${session.title}`,
      });
    } catch (error) {
      show(error instanceof Error ? error.message : 'Could not export backup');
    } finally {
      setBusySessionAction(null);
    }
  };

  const handleToggleArchived = async (session: SessionSummary) => {
    if (busySessionAction) return;
    const nextArchived = !session.archived_at;
    setBusySessionAction(`archive:${session.id}`);
    try {
      const api = await getApiClient(activeServerUrl);
      await api.setSessionArchived(session.id, nextArchived);
      await loadManagedSessions();
      show(nextArchived ? 'Session archived' : 'Session accepting pledges again');
    } catch (error) {
      show(error instanceof Error ? error.message : 'Could not update archive status');
    } finally {
      setBusySessionAction(null);
    }
  };

  const handleConfirmForgetWall = async () => {
    const target = forgetTarget;
    if (!target) return;
    setForgetTarget(null);
    try {
      await forgetWall(target.serverUrl, target.wall.sessionId);
      show(`Removed "${target.wall.title}" from saved walls`);
    } catch (error) {
      show(error instanceof Error ? error.message : 'Could not forget wall');
    }
  };

  const handleConfirmSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      const remainingOtherWalls = otherServerWalls.length > 0;
      await signOutInstance(activeServerUrl);
      setSignOutDialogOpen(false);
      show(`Signed out of ${compactServerLabel(activeServerUrl)}`);
      if (!remainingOtherWalls) {
        router.replace('/');
      }
    } catch (error) {
      show(error instanceof Error ? error.message : 'Could not sign out');
    } finally {
      setSigningOut(false);
    }
  };

  const handleSwitchServer = async (targetUrl: string, skipProbe = false) => {
    if (switchingUrl) return;
    setSwitcherError(null);
    setSwitchingUrl(targetUrl);
    try {
      await selectServer(targetUrl, { skipProbe });
      setSwitcherOpen(false);
      show(
        skipProbe
          ? `Switched offline to ${compactServerLabel(targetUrl)}`
          : `Switched to ${compactServerLabel(targetUrl)}`
      );
    } catch (error) {
      if (error instanceof ServerProbeError) {
        const msg =
          error.probe.status === 'upgrade-required'
            ? 'This server requires WallWishes v0.5.0 or newer.'
            : error.probe.error || error.message;
        setSwitcherError({
          url: targetUrl,
          message: msg,
          canSkipProbe: error.probe.status === 'unreachable',
        });
      } else {
        setSwitcherError({
          url: targetUrl,
          message: error instanceof Error ? error.message : 'Could not switch server',
          canSkipProbe: false,
        });
      }
    } finally {
      setSwitchingUrl(null);
    }
  };

  const handleConfirmRemoveServer = async () => {
    const target = removeServerTarget;
    if (!target) return;
    setRemoveServerTarget(null);
    try {
      await removeServer(target.baseUrl);
      show(`Removed ${compactServerLabel(target.baseUrl)}`);
    } catch (error) {
      show(error instanceof Error ? error.message : 'Could not remove server');
    }
  };

  const authStatusBadge =
    dashboardRole === 'super-admin'
      ? 'Super-Admin · Full Server Access'
      : dashboardRole === 'organizer'
        ? 'Organizer Mode'
        : 'Paired Walls (Passwordless)';

  const canSignOut = Boolean(bearerToken) || activeSavedWalls.length > 0;

  return (
    <View style={[styles.flex, { backgroundColor: palette.surface }]}>
      {/* Top Bar */}
      <View
        style={[
          styles.topBar,
          {
            paddingTop: Math.max(insets.top, 14) + 6,
            borderBottomColor: palette.outlineVariant,
            backgroundColor: palette.surface,
          },
        ]}
      >
        <View style={styles.topLeft}>
          <View style={[styles.brandBadge, { backgroundColor: palette.primary }]}>
            <PenLine size={16} color={palette.onPrimary} />
          </View>
          <View style={styles.titleBlock}>
            <Text
              style={[
                styles.brandTitle,
                { color: palette.onSurface, fontFamily: FONTS.brandExtraBold },
              ]}
            >
              WallWishes
            </Text>
            <Pressable
              onPress={() => {
                setSwitcherError(null);
                setSwitcherOpen(true);
              }}
              style={[
                styles.serverPill,
                {
                  backgroundColor: palette.secondaryContainer,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Switch server instance"
            >
              <Globe size={11} color={palette.onSecondaryContainer} />
              <Text
                numberOfLines={1}
                style={[
                  styles.serverPillText,
                  { color: palette.onSecondaryContainer, fontFamily: FONTS.bodyBold },
                ]}
              >
                {compactServerLabel(activeServerUrl)}
              </Text>
              <ChevronDown size={12} color={palette.onSecondaryContainer} />
            </Pressable>
          </View>
        </View>

        <View style={styles.topActions}>
          <M3IconButton
            accessibilityLabel="Help and Guide"
            variant="outlined"
            size={38}
            onPress={() => router.push('/help')}
            icon={<HelpCircle size={17} color={palette.onSurface} />}
          />
          <M3IconButton
            accessibilityLabel={`Theme: ${preference} (tap to cycle)`}
            variant="outlined"
            size={38}
            onPress={cyclePreference}
            icon={<ThemeIcon size={17} color={palette.onSurface} />}
          />
          {canSignOut ? (
            <M3IconButton
              accessibilityLabel="Sign out of this server"
              variant="outlined"
              size={38}
              onPress={() => setSignOutDialogOpen(true)}
              icon={<LogOut size={17} color={palette.error} />}
            />
          ) : null}
        </View>
      </View>

      <ScrollView
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void handlePullRefresh()}
            tintColor={palette.primary}
          />
        }
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 24) + 16 },
        ]}
      >
        <View style={styles.container}>
          {/* Auth Status & Primary Actions Card */}
          <M3Card variant="elevated" style={styles.heroCard}>
            <View style={styles.statusHeader}>
              <View
                style={[
                  styles.roleBadge,
                  {
                    backgroundColor:
                      dashboardRole === 'super-admin'
                        ? palette.primaryContainer
                        : palette.secondaryContainer,
                  },
                ]}
              >
                <Shield
                  size={13}
                  color={
                    dashboardRole === 'super-admin'
                      ? palette.onPrimaryContainer
                      : palette.onSecondaryContainer
                  }
                />
                <Text
                  style={[
                    styles.roleBadgeText,
                    {
                      color:
                        dashboardRole === 'super-admin'
                          ? palette.onPrimaryContainer
                          : palette.onSecondaryContainer,
                      fontFamily: FONTS.bodyBold,
                    },
                  ]}
                >
                  {authStatusBadge}
                </Text>
              </View>
            </View>

            {dashboardRole === 'organizer' ? (
              <Text
                style={[
                  styles.statusNote,
                  { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
                ]}
              >
                Organizer logins can launch new walls and manage locally saved walls. Sign in with a Super-Admin password to list all server sessions.
              </Text>
            ) : !bearerToken ? (
              <View style={styles.passwordlessInfo}>
                <Text
                  style={[
                    styles.statusNote,
                    { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
                  ]}
                >
                  Connected via saved Organizer Keys. Sign in with a dashboard password to create new walls on this server.
                </Text>
                <M3Button
                  title="Sign in with Password"
                  size="sm"
                  variant="tonal"
                  onPress={() => router.push('/?mode=login')}
                  icon={<KeyRound size={14} color={palette.onSecondaryContainer} />}
                />
              </View>
            ) : (
              <Text
                style={[
                  styles.statusNote,
                  { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
                ]}
              >
                Full server administration enabled: inspect all sessions, rotate keys, archive walls, and import or export JSON backups.
              </Text>
            )}

            {isPlainHttp ? (
              <View
                style={[
                  styles.amberBanner,
                  { backgroundColor: amberBg, borderColor: amberBorder },
                ]}
              >
                <AlertTriangle size={15} color={amberFg} />
                <Text
                  style={[
                    styles.amberText,
                    { color: amberFg, fontFamily: FONTS.bodyMedium },
                  ]}
                >
                  Unencrypted plain http:// connection — use only on trusted local networks.
                </Text>
              </View>
            ) : null}

            <View style={styles.quickActions}>
              {bearerToken ? (
                <M3Button
                  title="Create Wall"
                  variant="filled"
                  onPress={() => router.push('/walls/create')}
                  icon={<Plus size={16} color={palette.onPrimary} />}
                />
              ) : null}
              <View style={styles.quickSecondaryRow}>
                <M3Button
                  title="Scan Admin QR"
                  variant="tonal"
                  size="sm"
                  style={styles.flexBtn}
                  onPress={() => router.push('/scan-qr')}
                  icon={<QrCode size={15} color={palette.onSecondaryContainer} />}
                />
                <M3Button
                  title="Resume by ID / Key"
                  variant="outlined"
                  size="sm"
                  style={styles.flexBtn}
                  onPress={() => router.push('/scan-qr?tab=manual')}
                  icon={<KeyRound size={15} color={palette.primary} />}
                />
              </View>
            </View>
          </M3Card>

          {/* Super-Admin All Server Sessions */}
          {dashboardRole === 'super-admin' ? (
            <M3Card style={styles.sectionCard}>
              <View style={styles.sectionHeaderRow}>
                <View style={styles.sectionHeaderText}>
                  <Text
                    style={[
                      styles.sectionTitle,
                      { color: palette.onSurface, fontFamily: FONTS.brandBold },
                    ]}
                  >
                    Manage Server Sessions
                  </Text>
                  <Text
                    style={[
                      styles.sectionDesc,
                      { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
                    ]}
                  >
                    Archived sessions stop accepting pledges. Loading a backup creates a new session.
                  </Text>
                </View>
              </View>

              <View style={styles.mgmtToolbar}>
                <M3Button
                  title={busySessionAction === 'import' ? 'Loading…' : 'Load Backup (.json)'}
                  size="sm"
                  variant="tonal"
                  loading={busySessionAction === 'import'}
                  disabled={Boolean(busySessionAction)}
                  onPress={() => void handleImportBackup()}
                  icon={<Upload size={14} color={palette.onSecondaryContainer} />}
                />
                <M3Button
                  title="Refresh"
                  size="sm"
                  variant="outlined"
                  loading={sessionsLoading}
                  disabled={Boolean(busySessionAction)}
                  onPress={() => void loadManagedSessions()}
                  icon={<RefreshCw size={14} color={palette.primary} />}
                />
              </View>

              <M3TextField
                placeholder="Search title or Session ID"
                value={searchQuery}
                onChangeText={setSearchQuery}
                autoCapitalize="none"
                autoCorrect={false}
                rightAccessory={<Search size={17} color={palette.onSurfaceVariant} />}
              />

              <M3SegmentedButtons
                value={statusFilter}
                onChange={setStatusFilter}
                options={[
                  { value: 'all', label: 'All' },
                  { value: 'active', label: 'Active' },
                  { value: 'archived', label: 'Archived' },
                ]}
              />

              {sessionsError ? (
                <View
                  style={[
                    styles.errorBanner,
                    { backgroundColor: palette.errorContainer, borderColor: palette.error },
                  ]}
                >
                  <AlertCircle size={16} color={palette.onErrorContainer} />
                  <Text
                    style={[
                      styles.errorBannerText,
                      { color: palette.onErrorContainer, fontFamily: FONTS.bodyMedium },
                    ]}
                  >
                    {sessionsError}
                  </Text>
                </View>
              ) : null}

              {sessionsLoading && managedSessions === null ? (
                <View style={styles.centerState}>
                  <ActivityIndicator size="small" color={palette.primary} />
                  <Text
                    style={[
                      styles.emptyText,
                      { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
                    ]}
                  >
                    Loading server sessions…
                  </Text>
                </View>
              ) : filteredSessions.length === 0 ? (
                <Text
                  style={[
                    styles.emptyText,
                    { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
                  ]}
                >
                  No matching sessions.
                </Text>
              ) : (
                <View style={styles.sessionList}>
                  {filteredSessions.map((session) => {
                    const isArchived = Boolean(session.archived_at);
                    const isBusyThis =
                      busySessionAction?.endsWith(`:${session.id}`) ?? false;
                    return (
                      <View
                        key={session.id}
                        style={[
                          styles.sessionItem,
                          {
                            borderColor: palette.outlineVariant,
                            backgroundColor: palette.surfaceContainerLowest,
                          },
                        ]}
                      >
                        <View style={styles.sessionItemTop}>
                          <View style={styles.sessionItemMeta}>
                            <Text
                              style={[
                                styles.sessionTitle,
                                { color: palette.onSurface, fontFamily: FONTS.brandBold },
                              ]}
                            >
                              {session.title}
                            </Text>
                            <View style={styles.metaPillsRow}>
                              <View
                                style={[
                                  styles.monoPill,
                                  { backgroundColor: palette.surfaceContainerHigh },
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.monoPillText,
                                    { color: palette.onSurface, fontFamily: FONTS.bodyBold },
                                  ]}
                                >
                                  {session.id}
                                </Text>
                              </View>
                              <View
                                style={[
                                  styles.statePill,
                                  {
                                    backgroundColor: isArchived
                                      ? palette.errorContainer
                                      : palette.primaryContainer,
                                  },
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.statePillText,
                                    {
                                      color: isArchived
                                        ? palette.onErrorContainer
                                        : palette.onPrimaryContainer,
                                      fontFamily: FONTS.bodyBold,
                                    },
                                  ]}
                                >
                                  {isArchived ? 'Archived' : 'Active'}
                                </Text>
                              </View>
                              <Text
                                style={[
                                  styles.pledgeCountText,
                                  { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyMedium },
                                ]}
                              >
                                {session.pledge_count}{' '}
                                {session.pledge_count === 1 ? 'pledge' : 'pledges'}
                              </Text>
                            </View>
                          </View>
                        </View>

                        <View style={styles.sessionActions}>
                          <M3Button
                            title="Open Admin"
                            size="xs"
                            variant="filled"
                            disabled={Boolean(busySessionAction)}
                            onPress={() => openAdminConsole(session.id)}
                            icon={<Shield size={13} color={palette.onPrimary} />}
                          />
                          <M3Button
                            title="Reset Admin Key"
                            size="xs"
                            variant="outlined"
                            loading={busySessionAction === `rotate:${session.id}`}
                            disabled={Boolean(busySessionAction) && !isBusyThis}
                            onPress={() => setRotateTarget(session)}
                            icon={<KeyRound size={13} color={palette.primary} />}
                          />
                          <M3Button
                            title="Export Backup"
                            size="xs"
                            variant="outlined"
                            loading={busySessionAction === `export:${session.id}`}
                            disabled={Boolean(busySessionAction) && !isBusyThis}
                            onPress={() => void handleExportBackup(session)}
                            icon={<Download size={13} color={palette.primary} />}
                          />
                          <M3Button
                            title={isArchived ? 'Unarchive' : 'Archive'}
                            size="xs"
                            variant="tonal"
                            loading={busySessionAction === `archive:${session.id}`}
                            disabled={Boolean(busySessionAction) && !isBusyThis}
                            onPress={() => void handleToggleArchived(session)}
                            icon={
                              isArchived ? (
                                <ArchiveRestore size={13} color={palette.onSecondaryContainer} />
                              ) : (
                                <Archive size={13} color={palette.onSecondaryContainer} />
                              )
                            }
                          />
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </M3Card>
          ) : null}

          {/* Saved / Paired Walls on Active Server */}
          <M3Card style={styles.sectionCard}>
            <View style={styles.sectionHeaderText}>
              <Text
                style={[
                  styles.sectionTitle,
                  { color: palette.onSurface, fontFamily: FONTS.brandBold },
                ]}
              >
                Saved & Paired Walls
              </Text>
              <Text
                style={[
                  styles.sectionDesc,
                  { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
                ]}
              >
                Walls saved or paired on {compactServerLabel(activeServerUrl)}.
              </Text>
            </View>

            {activeSavedWalls.length === 0 ? (
              <View
                style={[
                  styles.emptyBox,
                  {
                    borderColor: palette.outlineVariant,
                    backgroundColor: palette.surfaceContainerLowest,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.emptyText,
                    { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
                  ]}
                >
                  {bearerToken
                    ? 'No saved walls on this device yet. Create a wall or scan an Admin QR code to get started.'
                    : 'No paired walls on this server. Scan an Admin QR or enter a Session ID and Organizer Key.'}
                </Text>
              </View>
            ) : (
              <View style={styles.sessionList}>
                {activeSavedWalls.map((wall) => (
                  <SavedWallCard
                    key={wall.sessionId}
                    wall={wall}
                    onOpen={() => openAdminConsole(wall.sessionId, activeServerUrl)}
                    onForget={() => setForgetTarget({ serverUrl: activeServerUrl, wall })}
                  />
                ))}
              </View>
            )}
          </M3Card>

          {/* Other Server Instances */}
          {otherServerWalls.length > 0 ? (
            <M3Card style={styles.sectionCard}>
              <Pressable
                onPress={() => setOtherInstancesOpen((prev) => !prev)}
                style={styles.collapseHeader}
                accessibilityRole="button"
                accessibilityLabel="Toggle Other Server Instances"
              >
                <View style={styles.sectionHeaderText}>
                  <Text
                    style={[
                      styles.sectionTitle,
                      { color: palette.onSurface, fontFamily: FONTS.brandBold },
                    ]}
                  >
                    Other Server Instances
                  </Text>
                  <Text
                    style={[
                      styles.sectionDesc,
                      { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
                    ]}
                  >
                    {otherServerWalls.reduce((sum, item) => sum + item.walls.length, 0)} saved walls across{' '}
                    {otherServerWalls.length} other{' '}
                    {otherServerWalls.length === 1 ? 'server' : 'servers'}
                  </Text>
                </View>
                {otherInstancesOpen ? (
                  <ChevronUp size={20} color={palette.onSurfaceVariant} />
                ) : (
                  <ChevronDown size={20} color={palette.onSurfaceVariant} />
                )}
              </Pressable>

              {otherInstancesOpen ? (
                <View style={styles.otherServersWrap}>
                  {otherServerWalls.map(({ server, walls }) => (
                    <View key={server.baseUrl} style={styles.otherServerGroup}>
                      <View style={styles.otherServerHeadingRow}>
                        <Server size={14} color={palette.primary} />
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.otherServerUrl,
                            { color: palette.onSurface, fontFamily: FONTS.bodyBold },
                          ]}
                        >
                          {server.label ? `${server.label} · ${server.baseUrl}` : server.baseUrl}
                        </Text>
                      </View>
                      {walls.map((wall) => (
                        <SavedWallCard
                          key={`${server.baseUrl}:${wall.sessionId}`}
                          wall={wall}
                          onOpen={() => openAdminConsole(wall.sessionId, server.baseUrl)}
                          onForget={() => setForgetTarget({ serverUrl: server.baseUrl, wall })}
                        />
                      ))}
                    </View>
                  ))}
                </View>
              ) : null}
            </M3Card>
          ) : null}
        </View>
      </ScrollView>

      {/* Sign Out Confirmation Dialog */}
      <M3Dialog
        open={signOutDialogOpen}
        title="Sign Out of Server?"
        onClose={() => setSignOutDialogOpen(false)}
        actions={
          <>
            <M3Button
              title="Cancel"
              variant="text"
              disabled={signingOut}
              onPress={() => setSignOutDialogOpen(false)}
            />
            <M3Button
              title={signingOut ? 'Signing Out…' : 'Sign Out'}
              variant="danger"
              loading={signingOut}
              onPress={() => void handleConfirmSignOut()}
            />
          </>
        }
      >
        <Text
          style={[
            styles.dialogText,
            { color: palette.onSurface, fontFamily: FONTS.bodyRegular },
          ]}
        >
          {activeSavedWalls.length > 0
            ? `Signing out of ${activeServerUrl} will clear your dashboard token, ${activeSavedWalls.length} saved Organizer ${activeSavedWalls.length === 1 ? 'Key' : 'Keys'}, and cached wall data for this server instance. Credentials saved for other servers will stay untouched.`
            : `Sign out of ${activeServerUrl} and clear this server's dashboard token and cached wall data? Other servers will remain untouched.`}
        </Text>
      </M3Dialog>

      {/* Reset Admin Key Confirmation Dialog */}
      <M3Dialog
        open={Boolean(rotateTarget)}
        title="Reset Admin Key?"
        onClose={() => setRotateTarget(null)}
        actions={
          <>
            <M3Button title="Cancel" variant="text" onPress={() => setRotateTarget(null)} />
            <M3Button
              title="Reset Admin Key"
              variant="filled"
              onPress={() => void handleConfirmRotate()}
            />
          </>
        }
      >
        <Text
          style={[
            styles.dialogText,
            { color: palette.onSurface, fontFamily: FONTS.bodyRegular },
          ]}
        >
          Generating a new Admin Console link for{' '}
          <Text style={{ fontFamily: FONTS.bodyBold }}>{rotateTarget?.title}</Text> will
          immediately invalidate the previous Organizer Key. Public Kiosk and Showcase URLs stay the same.
        </Text>
      </M3Dialog>

      {/* Forget Wall Confirmation Dialog */}
      <M3Dialog
        open={Boolean(forgetTarget)}
        title="Forget Saved Wall?"
        onClose={() => setForgetTarget(null)}
        actions={
          <>
            <M3Button title="Cancel" variant="text" onPress={() => setForgetTarget(null)} />
            <M3Button
              title="Forget Wall"
              variant="danger"
              onPress={() => void handleConfirmForgetWall()}
            />
          </>
        }
      >
        <Text
          style={[
            styles.dialogText,
            { color: palette.onSurface, fontFamily: FONTS.bodyRegular },
          ]}
        >
          Remove <Text style={{ fontFamily: FONTS.bodyBold }}>{forgetTarget?.wall.title}</Text> (
          {forgetTarget?.wall.sessionId}) from this device and clear its stored Organizer Key and offline cache? The session on the server will not be deleted.
        </Text>
      </M3Dialog>

      {/* Server Switcher Dialog */}
      <M3Dialog
        open={switcherOpen}
        title="Server Instances"
        onClose={() => setSwitcherOpen(false)}
        actions={
          <>
            <M3Button title="Close" variant="text" onPress={() => setSwitcherOpen(false)} />
            <M3Button
              title="Add / Change Server URL"
              variant="filled"
              onPress={() => {
                setSwitcherOpen(false);
                router.push('/?mode=switch');
              }}
              icon={<Plus size={15} color={palette.onPrimary} />}
            />
          </>
        }
      >
        {switcherError ? (
          <View
            style={[
              styles.errorBanner,
              { backgroundColor: palette.errorContainer, borderColor: palette.error },
            ]}
          >
            <AlertCircle size={16} color={palette.onErrorContainer} />
            <View style={styles.switcherErrBody}>
              <Text
                style={[
                  styles.errorBannerText,
                  { color: palette.onErrorContainer, fontFamily: FONTS.bodyMedium },
                ]}
              >
                {switcherError.message}
              </Text>
              {switcherError.canSkipProbe ? (
                <M3Button
                  title="Switch Offline Anyway"
                  size="xs"
                  variant="tonal"
                  onPress={() => void handleSwitchServer(switcherError.url, true)}
                />
              ) : null}
            </View>
          </View>
        ) : null}

        <View style={styles.switcherList}>
          {servers.map((srv) => {
            const isActive = srv.baseUrl === activeServerUrl;
            const wallsCount = savedWallsByServer[srv.baseUrl]?.length ?? 0;
            const isDefault = srv.baseUrl === DEFAULT_SERVER_URL;
            const isSwitching = switchingUrl === srv.baseUrl;
            return (
              <View
                key={srv.baseUrl}
                style={[
                  styles.switcherRow,
                  {
                    borderColor: isActive ? palette.primary : palette.outlineVariant,
                    backgroundColor: isActive
                      ? palette.primaryContainer
                      : palette.surfaceContainerLowest,
                  },
                ]}
              >
                <Pressable
                  disabled={Boolean(switchingUrl)}
                  onPress={() => {
                    if (isActive) {
                      setSwitcherOpen(false);
                    } else {
                      void handleSwitchServer(srv.baseUrl);
                    }
                  }}
                  style={styles.switcherInfo}
                >
                  <View style={styles.switcherTitleLine}>
                    {isSwitching ? (
                      <ActivityIndicator size="small" color={palette.primary} />
                    ) : isActive ? (
                      <Check size={15} color={palette.onPrimaryContainer} />
                    ) : null}
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.switcherName,
                        {
                          color: isActive ? palette.onPrimaryContainer : palette.onSurface,
                          fontFamily: FONTS.bodyBold,
                        },
                      ]}
                    >
                      {srv.label ?? compactServerLabel(srv.baseUrl)}
                    </Text>
                  </View>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.switcherUrl,
                      {
                        color: isActive
                          ? palette.onPrimaryContainer
                          : palette.onSurfaceVariant,
                        fontFamily: FONTS.bodyRegular,
                      },
                    ]}
                  >
                    {srv.baseUrl}
                  </Text>
                  <Text
                    style={[
                      styles.switcherMeta,
                      {
                        color: isActive
                          ? palette.onPrimaryContainer
                          : palette.onSurfaceVariant,
                        fontFamily: FONTS.bodyMedium,
                      },
                    ]}
                  >
                    {[
                      srv.dashboardRole === 'super-admin'
                        ? 'Super-Admin'
                        : srv.dashboardRole === 'organizer'
                          ? 'Organizer'
                          : 'Passwordless',
                      `${wallsCount} ${wallsCount === 1 ? 'wall' : 'walls'}`,
                      srv.serverVersion ? `v${srv.serverVersion}` : null,
                      srv.isPlainHttp ? 'HTTP' : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                </Pressable>

                {!isDefault ? (
                  <M3IconButton
                    accessibilityLabel={`Remove ${srv.baseUrl}`}
                    size={34}
                    onPress={() => {
                      setSwitcherOpen(false);
                      setRemoveServerTarget(srv);
                    }}
                    icon={
                      <Trash2
                        size={16}
                        color={isActive ? palette.onPrimaryContainer : palette.error}
                      />
                    }
                  />
                ) : null}
              </View>
            );
          })}
        </View>
      </M3Dialog>

      {/* Remove Custom Server Confirmation */}
      <M3Dialog
        open={Boolean(removeServerTarget)}
        title="Remove Server?"
        onClose={() => setRemoveServerTarget(null)}
        actions={
          <>
            <M3Button title="Cancel" variant="text" onPress={() => setRemoveServerTarget(null)} />
            <M3Button
              title="Remove"
              variant="danger"
              onPress={() => void handleConfirmRemoveServer()}
            />
          </>
        }
      >
        <Text
          style={[
            styles.dialogText,
            { color: palette.onSurface, fontFamily: FONTS.bodyRegular },
          ]}
        >
          Remove {removeServerTarget?.baseUrl} and clear its saved credentials and cached walls from this device?
        </Text>
      </M3Dialog>

      {/* Session Access Modal (after Rotate Key or Load Backup) */}
      <SessionAccessModal
        open={Boolean(accessModal)}
        session={accessModal?.session ?? null}
        adminToken={accessModal?.adminToken ?? ''}
        serverUrl={activeServerUrl}
        onClose={() => setAccessModal(null)}
        onOpenAdmin={(sessionId) => openAdminConsole(sessionId, activeServerUrl)}
      />
    </View>
  );
}

function SavedWallCard({
  wall,
  onOpen,
  onForget,
}: {
  wall: SavedWallRecord;
  onOpen: () => void;
  onForget: () => void;
}) {
  const { palette } = useAppTheme();
  const isArchived = Boolean(wall.archivedAt);

  return (
    <View
      style={[
        styles.sessionItem,
        {
          borderColor: palette.outlineVariant,
          backgroundColor: palette.surfaceContainerLowest,
        },
      ]}
    >
      <View style={styles.savedWallHeader}>
        <View style={[styles.colorSwatch, { backgroundColor: wall.seedColor || '#4A3B8C' }]} />
        <View style={styles.sessionItemMeta}>
          <Text
            style={[
              styles.sessionTitle,
              { color: palette.onSurface, fontFamily: FONTS.brandBold },
            ]}
          >
            {wall.title}
          </Text>
          <View style={styles.metaPillsRow}>
            <View
              style={[
                styles.monoPill,
                { backgroundColor: palette.surfaceContainerHigh },
              ]}
            >
              <Text
                style={[
                  styles.monoPillText,
                  { color: palette.onSurface, fontFamily: FONTS.bodyBold },
                ]}
              >
                {wall.sessionId}
              </Text>
            </View>
            {isArchived ? (
              <View style={[styles.statePill, { backgroundColor: palette.errorContainer }]}>
                <Text
                  style={[
                    styles.statePillText,
                    { color: palette.onErrorContainer, fontFamily: FONTS.bodyBold },
                  ]}
                >
                  Archived
                </Text>
              </View>
            ) : null}
            <Text
              style={[
                styles.pledgeCountText,
                { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
              ]}
            >
              Visited {formatVisitDate(wall.lastVisitedAt)}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.sessionActions}>
        <M3Button
          title="Open Admin"
          size="xs"
          variant="filled"
          onPress={onOpen}
          icon={<Shield size={13} color={palette.onPrimary} />}
        />
        <M3Button
          title="Forget"
          size="xs"
          variant="outlined"
          onPress={onForget}
          icon={<Trash2 size={13} color={palette.primary} />}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
  },
  topLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandBadge: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleBlock: {
    flex: 1,
    gap: 3,
  },
  brandTitle: {
    fontSize: 18,
    letterSpacing: -0.3,
  },
  serverPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
    maxWidth: '100%',
  },
  serverPillText: {
    fontSize: 11,
    flexShrink: 1,
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
    alignItems: 'center',
  },
  container: {
    width: '100%',
    maxWidth: 640,
    gap: 16,
  },
  heroCard: {
    gap: 12,
    padding: 18,
  },
  statusHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  roleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  roleBadgeText: {
    fontSize: 12,
  },
  statusNote: {
    fontSize: 13,
    lineHeight: 19,
  },
  passwordlessInfo: {
    gap: 10,
    alignItems: 'flex-start',
  },
  amberBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
  },
  amberText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
  },
  quickActions: {
    gap: 10,
    paddingTop: 2,
  },
  quickSecondaryRow: {
    flexDirection: 'row',
    gap: 8,
  },
  flexBtn: {
    flex: 1,
  },
  sectionCard: {
    gap: 14,
    padding: 18,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  sectionHeaderText: {
    flex: 1,
    gap: 3,
  },
  sectionTitle: {
    fontSize: 19,
  },
  sectionDesc: {
    fontSize: 13,
    lineHeight: 18,
  },
  mgmtToolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
  },
  errorBannerText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  switcherErrBody: {
    flex: 1,
    gap: 8,
    alignItems: 'flex-start',
  },
  centerState: {
    alignItems: 'center',
    gap: 8,
    paddingVertical: 16,
  },
  emptyBox: {
    borderRadius: 16,
    borderWidth: 1,
    borderStyle: 'dashed',
    padding: 16,
  },
  emptyText: {
    fontSize: 13,
    lineHeight: 19,
  },
  sessionList: {
    gap: 10,
  },
  sessionItem: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  sessionItemTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },
  savedWallHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  colorSwatch: {
    width: 34,
    height: 34,
    borderRadius: 10,
  },
  sessionItemMeta: {
    flex: 1,
    gap: 6,
  },
  sessionTitle: {
    fontSize: 16,
  },
  metaPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  monoPill: {
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  monoPillText: {
    fontSize: 12,
    letterSpacing: 0.4,
  },
  statePill: {
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 2,
  },
  statePillText: {
    fontSize: 11,
  },
  pledgeCountText: {
    fontSize: 12,
  },
  sessionActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  collapseHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  otherServersWrap: {
    gap: 14,
  },
  otherServerGroup: {
    gap: 8,
  },
  otherServerHeadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  otherServerUrl: {
    flex: 1,
    fontSize: 13,
  },
  dialogText: {
    fontSize: 14,
    lineHeight: 20,
  },
  switcherList: {
    gap: 8,
  },
  switcherRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
  },
  switcherInfo: {
    flex: 1,
    gap: 2,
  },
  switcherTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  switcherName: {
    fontSize: 14,
    flexShrink: 1,
  },
  switcherUrl: {
    fontSize: 12,
  },
  switcherMeta: {
    fontSize: 11,
    marginTop: 2,
  },
});
