import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Globe,
  HelpCircle,
  KeyRound,
  Moon,
  PenLine,
  QrCode,
  RefreshCw,
  Server,
  Smartphone,
  Sun,
  Trash2,
} from 'lucide-react-native';
import { ServerProbeError, useAppState } from '@/context/AppStateContext';
import { useSnackbar } from '@/context/SnackbarContext';
import { FONTS, useAppTheme } from '@/context/ThemeContext';
import { M3Button } from '@/components/ui/M3Button';
import { M3Card } from '@/components/ui/M3Card';
import { M3Chip } from '@/components/ui/M3Chip';
import { M3Dialog } from '@/components/ui/M3Dialog';
import { M3IconButton } from '@/components/ui/M3IconButton';
import { M3TextField } from '@/components/ui/M3TextField';
import {
  DEFAULT_SERVER_URL,
  type ServerInstanceRecord,
  type ServerProbeResult,
} from '@/lib/server-registry';

function formatProbeError(probe: ServerProbeResult): string {
  if (probe.status === 'upgrade-required') {
    const versionSuffix = probe.version ? ` (detected v${probe.version})` : '';
    return `This server is running an older version of WallWishes${versionSuffix}. Upgrade the server to v0.5.0 or newer to connect the mobile companion.`;
  }
  return probe.error || 'Could not verify this WallWishes server.';
}

function getProbeBadge(probe?: ServerProbeResult, fallbackStatus?: ServerProbeResult['status'], fallbackVersion?: string) {
  const status = probe?.status ?? fallbackStatus;
  const version = probe?.version ?? fallbackVersion;
  switch (status) {
    case 'ready':
      return {
        label: version ? `Ready · v${version}` : 'Ready',
        tone: 'ok' as const,
      };
    case 'upgrade-required':
      return {
        label: 'Upgrade required',
        tone: 'warn' as const,
      };
    case 'invalid-server':
      return {
        label: 'Invalid server',
        tone: 'error' as const,
      };
    case 'unreachable':
      return {
        label: 'Unreachable',
        tone: 'error' as const,
      };
    default:
      return {
        label: 'Checking…',
        tone: 'neutral' as const,
      };
  }
}

export default function ConnectScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ mode?: string; addServer?: string }>();
  const { palette, resolvedMode, preference, cyclePreference, resetSeedColor } = useAppTheme();
  const { show } = useSnackbar();
  const {
    ready,
    activeServerUrl,
    activeServer,
    servers,
    bearerToken,
    savedWallsByServer,
    probeByServer,
    probeServer,
    selectServer,
    removeServer,
    loginDashboard,
  } = useAppState();

  const stayOnScreen =
    params.mode === 'login' ||
    params.mode === 'switch' ||
    Boolean(params.addServer);

  const hasAnySavedWalls = useMemo(
    () => Object.values(savedWallsByServer).some((list) => list.length > 0),
    [savedWallsByServer]
  );

  const shouldAutoRedirect =
    ready && !stayOnScreen && (Boolean(bearerToken) || hasAnySavedWalls);

  const [password, setPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [submittingLogin, setSubmittingLogin] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginProbeError, setLoginProbeError] = useState<ServerProbeResult | null>(null);

  const [serverExpanded, setServerExpanded] = useState(params.mode === 'switch' || Boolean(params.addServer));
  const [customUrl, setCustomUrl] = useState(activeServerUrl);
  const [testingServer, setTestingServer] = useState(false);
  const [serverPanelError, setServerPanelError] = useState<string | null>(null);
  const [serverToRemove, setServerToRemove] = useState<ServerInstanceRecord | null>(null);

  useEffect(() => {
    setCustomUrl(activeServerUrl);
  }, [activeServerUrl]);

  useEffect(() => {
    if (params.mode === 'switch' || params.addServer) {
      setServerExpanded(true);
    }
  }, [params.mode, params.addServer]);

  useEffect(() => {
    if (shouldAutoRedirect) {
      router.replace('/walls');
    }
  }, [router, shouldAutoRedirect]);

  useEffect(() => {
    if (!ready || shouldAutoRedirect) return;
    if (!probeByServer[activeServerUrl]) {
      void probeServer(activeServerUrl).catch(() => {});
    }
  }, [activeServerUrl, probeByServer, probeServer, ready, shouldAutoRedirect]);

  const activeProbe = probeByServer[activeServerUrl];
  const probeBadge = getProbeBadge(
    activeProbe,
    activeServer?.lastHealthStatus,
    activeServer?.serverVersion
  );

  const isPlainHttp = activeProbe?.isPlainHttp ?? activeServer?.isPlainHttp ?? activeServerUrl.startsWith('http://');
  const amberBg = resolvedMode === 'dark' ? '#3B2B08' : '#FEF3C7';
  const amberBorder = resolvedMode === 'dark' ? '#854D0E' : '#F59E0B';
  const amberFg = resolvedMode === 'dark' ? '#FDE68A' : '#78350F';

  const ThemeIcon =
    preference === 'light' ? Sun : preference === 'dark' ? Moon : Smartphone;

  const handleSignIn = async () => {
    if (submittingLogin) return;
    if (!password) {
      setLoginError('Enter your dashboard password.');
      return;
    }
    setLoginError(null);
    setLoginProbeError(null);
    setSubmittingLogin(true);
    try {
      await loginDashboard(password, activeServerUrl);
      setPassword('');
      resetSeedColor();
      router.replace('/walls');
    } catch (error) {
      if (error instanceof ServerProbeError) {
        setLoginProbeError(error.probe);
        setLoginError(null);
      } else {
        setLoginError(error instanceof Error ? error.message : 'Could not sign in. Please try again.');
      }
    } finally {
      setSubmittingLogin(false);
    }
  };

  const handleTestAndConnect = async (targetUrl: string) => {
    if (testingServer) return;
    setServerPanelError(null);
    setLoginProbeError(null);
    setTestingServer(true);
    try {
      const { server, probe } = await selectServer(targetUrl);
      setCustomUrl(server.baseUrl);
      show(
        probe?.version
          ? `Connected to ${server.baseUrl} (v${probe.version})`
          : `Connected to ${server.baseUrl}`
      );
    } catch (error) {
      if (error instanceof ServerProbeError) {
        setServerPanelError(formatProbeError(error.probe));
      } else {
        setServerPanelError(error instanceof Error ? error.message : 'Could not connect to server');
      }
    } finally {
      setTestingServer(false);
    }
  };

  const handleConfirmRemoveServer = async () => {
    const target = serverToRemove;
    if (!target) return;
    setServerToRemove(null);
    try {
      await removeServer(target.baseUrl);
      show(`Removed ${target.baseUrl}`);
    } catch (error) {
      show(error instanceof Error ? error.message : 'Could not remove server');
    }
  };

  if (shouldAutoRedirect) {
    return (
      <View style={[styles.redirectScreen, { backgroundColor: palette.surface }]}>
        <ActivityIndicator size="large" color={palette.primary} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.flex, { backgroundColor: palette.surface }]}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: Math.max(insets.top, 16) + 8,
            paddingBottom: Math.max(insets.bottom, 24) + 16,
          },
        ]}
      >
        <View style={styles.container}>
          {/* Top Bar */}
          <View style={styles.topBar}>
            <View style={styles.brandRow}>
              <View style={[styles.brandBadge, { backgroundColor: palette.primary }]}>
                <PenLine size={18} color={palette.onPrimary} />
              </View>
              <Text
                style={[
                  styles.brandTitle,
                  { color: palette.onSurface, fontFamily: FONTS.brandExtraBold },
                ]}
              >
                WallWishes
              </Text>
            </View>

            <View style={styles.topActions}>
              <M3IconButton
                accessibilityLabel="Help and Guide"
                variant="outlined"
                onPress={() => router.push('/help')}
                icon={<HelpCircle size={18} color={palette.onSurface} />}
              />
              <M3IconButton
                accessibilityLabel={`Theme: ${preference} (tap to cycle)`}
                variant="outlined"
                onPress={cyclePreference}
                icon={<ThemeIcon size={18} color={palette.onSurface} />}
              />
            </View>
          </View>

          {/* Main Sign In Card */}
          <M3Card variant="elevated" style={styles.mainCard}>
            <View style={styles.cardHeader}>
              <Text
                style={[
                  styles.heading,
                  { color: palette.onSurface, fontFamily: FONTS.brandExtraBold },
                ]}
              >
                Sign in
              </Text>
              <Text
                style={[
                  styles.subheading,
                  { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
                ]}
              >
                Enter your dashboard password to create and manage pledge walls.
              </Text>
            </View>

            {loginProbeError ? (
              <View
                style={[
                  styles.alertBanner,
                  {
                    backgroundColor: palette.errorContainer,
                    borderColor: palette.error,
                  },
                ]}
              >
                <AlertCircle size={18} color={palette.onErrorContainer} />
                <Text
                  style={[
                    styles.alertText,
                    { color: palette.onErrorContainer, fontFamily: FONTS.bodyMedium },
                  ]}
                >
                  {formatProbeError(loginProbeError)}
                </Text>
              </View>
            ) : null}

            <M3TextField
              label="Dashboard Password"
              placeholder="Enter password"
              value={password}
              onChangeText={(text) => {
                setPassword(text);
                if (loginError) setLoginError(null);
              }}
              secureTextEntry={!passwordVisible}
              autoCapitalize="none"
              autoCorrect={false}
              errorText={loginError ?? undefined}
              rightAccessory={
                <M3IconButton
                  accessibilityLabel={passwordVisible ? 'Hide password' : 'Show password'}
                  size={34}
                  onPress={() => setPasswordVisible((prev) => !prev)}
                  icon={
                    passwordVisible ? (
                      <EyeOff size={18} color={palette.onSurfaceVariant} />
                    ) : (
                      <Eye size={18} color={palette.onSurfaceVariant} />
                    )
                  }
                />
              }
            />

            <M3Button
              title={submittingLogin ? 'Signing in…' : 'Sign in'}
              variant="filled"
              loading={submittingLogin}
              onPress={() => void handleSignIn()}
              icon={<ArrowRight size={16} color={palette.onPrimary} />}
            />

            {/* Divider */}
            <View style={styles.dividerRow}>
              <View style={[styles.dividerLine, { backgroundColor: palette.outlineVariant }]} />
              <Text
                style={[
                  styles.dividerLabel,
                  { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyMedium },
                ]}
              >
                OR PAIR A WALL WITHOUT A PASSWORD
              </Text>
              <View style={[styles.dividerLine, { backgroundColor: palette.outlineVariant }]} />
            </View>

            {/* Passwordless Entry */}
            <View style={styles.passwordlessStack}>
              <M3Button
                title="Scan Admin QR"
                variant="tonal"
                onPress={() => router.push('/scan-qr')}
                icon={<QrCode size={16} color={palette.onSecondaryContainer} />}
              />
              <M3Button
                title="Join with Session ID & Key"
                variant="outlined"
                onPress={() => router.push('/scan-qr?tab=manual')}
                icon={<KeyRound size={16} color={palette.primary} />}
              />
              {hasAnySavedWalls && stayOnScreen ? (
                <M3Button
                  title="Back to My Walls"
                  variant="text"
                  onPress={() => router.replace('/walls')}
                />
              ) : null}
            </View>
          </M3Card>

          {/* Server URL Card */}
          <M3Card style={styles.serverCard}>
            <Pressable
              onPress={() => setServerExpanded((prev) => !prev)}
              style={styles.serverHeaderBtn}
              accessibilityRole="button"
              accessibilityLabel="Toggle Server URL settings"
            >
              <View style={styles.serverHeaderLeft}>
                <View style={[styles.serverIconWrap, { backgroundColor: palette.secondaryContainer }]}>
                  <Server size={16} color={palette.onSecondaryContainer} />
                </View>
                <View style={styles.serverTitleWrap}>
                  <View style={styles.serverLabelRow}>
                    <Text
                      style={[
                        styles.serverLabel,
                        { color: palette.onSurface, fontFamily: FONTS.bodyBold },
                      ]}
                    >
                      Server URL
                    </Text>
                    <View
                      style={[
                        styles.statusBadge,
                        {
                          backgroundColor:
                            probeBadge.tone === 'ok'
                              ? palette.primaryContainer
                              : probeBadge.tone === 'error'
                                ? palette.errorContainer
                                : probeBadge.tone === 'warn'
                                  ? amberBg
                                  : palette.surfaceContainerHighest,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusBadgeText,
                          {
                            color:
                              probeBadge.tone === 'ok'
                                ? palette.onPrimaryContainer
                                : probeBadge.tone === 'error'
                                  ? palette.onErrorContainer
                                  : probeBadge.tone === 'warn'
                                    ? amberFg
                                    : palette.onSurfaceVariant,
                            fontFamily: FONTS.bodyBold,
                          },
                        ]}
                      >
                        {probeBadge.label}
                      </Text>
                    </View>
                  </View>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.serverUrlText,
                      { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
                    ]}
                  >
                    {activeServerUrl}
                  </Text>
                </View>
              </View>

              <View style={styles.serverChevron}>
                <Text
                  style={[
                    styles.changeLabel,
                    { color: palette.primary, fontFamily: FONTS.bodyBold },
                  ]}
                >
                  {serverExpanded ? 'Hide' : 'Change'}
                </Text>
                {serverExpanded ? (
                  <ChevronUp size={16} color={palette.primary} />
                ) : (
                  <ChevronDown size={16} color={palette.primary} />
                )}
              </View>
            </Pressable>

            {isPlainHttp ? (
              <View
                style={[
                  styles.amberBanner,
                  { backgroundColor: amberBg, borderColor: amberBorder },
                ]}
              >
                <AlertTriangle size={16} color={amberFg} />
                <Text
                  style={[
                    styles.amberText,
                    { color: amberFg, fontFamily: FONTS.bodyMedium },
                  ]}
                >
                  Plain http:// is unencrypted. Use it only on trusted local/LAN networks; HTTPS is strongly recommended on public networks.
                </Text>
              </View>
            ) : null}

            {activeProbe?.status === 'upgrade-required' ? (
              <View
                style={[
                  styles.alertBanner,
                  { backgroundColor: palette.errorContainer, borderColor: palette.error },
                ]}
              >
                <AlertCircle size={16} color={palette.onErrorContainer} />
                <Text
                  style={[
                    styles.alertText,
                    { color: palette.onErrorContainer, fontFamily: FONTS.bodyMedium },
                  ]}
                >
                  {formatProbeError(activeProbe)}
                </Text>
              </View>
            ) : null}

            {serverExpanded ? (
              <View style={styles.serverPanel}>
                <M3TextField
                  label="Custom Server URL"
                  placeholder="https://pledge.yourdomain.com"
                  value={customUrl}
                  onChangeText={(text) => {
                    setCustomUrl(text);
                    if (serverPanelError) setServerPanelError(null);
                  }}
                  keyboardType="url"
                  autoCapitalize="none"
                  autoCorrect={false}
                  supportingText="Supports root domains and subpath deployments (e.g. https://host/wallwishes)."
                  errorText={serverPanelError ?? undefined}
                />

                <View style={styles.serverQuickRow}>
                  <M3Chip
                    label="Use Cloud Default"
                    selected={customUrl.trim() === DEFAULT_SERVER_URL}
                    icon={<Globe size={13} color={palette.primary} />}
                    onPress={() => {
                      setCustomUrl(DEFAULT_SERVER_URL);
                      void handleTestAndConnect(DEFAULT_SERVER_URL);
                    }}
                  />
                </View>

                <M3Button
                  title={testingServer ? 'Testing Connection…' : 'Test & Connect'}
                  variant="tonal"
                  loading={testingServer}
                  onPress={() => void handleTestAndConnect(customUrl)}
                  icon={<RefreshCw size={15} color={palette.onSecondaryContainer} />}
                />

                {servers.length > 1 ? (
                  <View style={styles.recentServersWrap}>
                    <Text
                      style={[
                        styles.recentServersHeading,
                        { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyBold },
                      ]}
                    >
                      RECENT SERVERS
                    </Text>
                    {servers.map((srv) => {
                      const isActive = srv.baseUrl === activeServerUrl;
                      const probe = probeByServer[srv.baseUrl];
                      const badge = getProbeBadge(probe, srv.lastHealthStatus, srv.serverVersion);
                      const isDefault = srv.baseUrl === DEFAULT_SERVER_URL;
                      return (
                        <View
                          key={srv.baseUrl}
                          style={[
                            styles.recentServerRow,
                            {
                              borderColor: isActive ? palette.primary : palette.outlineVariant,
                              backgroundColor: isActive
                                ? palette.primaryContainer
                                : palette.surfaceContainerLowest,
                            },
                          ]}
                        >
                          <Pressable
                            onPress={() => void handleTestAndConnect(srv.baseUrl)}
                            style={styles.recentServerInfo}
                          >
                            <View style={styles.recentTitleLine}>
                              {isActive ? (
                                <Check size={14} color={palette.onPrimaryContainer} />
                              ) : null}
                              <Text
                                numberOfLines={1}
                                style={[
                                  styles.recentServerUrl,
                                  {
                                    color: isActive ? palette.onPrimaryContainer : palette.onSurface,
                                    fontFamily: FONTS.bodyBold,
                                  },
                                ]}
                              >
                                {srv.label ?? srv.baseUrl}
                              </Text>
                            </View>
                            <Text
                              numberOfLines={1}
                              style={[
                                styles.recentServerMeta,
                                {
                                  color: isActive
                                    ? palette.onPrimaryContainer
                                    : palette.onSurfaceVariant,
                                  fontFamily: FONTS.bodyRegular,
                                },
                              ]}
                            >
                              {srv.label ? `${srv.baseUrl} · ` : ''}
                              {badge.label}
                            </Text>
                          </Pressable>

                          {!isDefault ? (
                            <M3IconButton
                              accessibilityLabel={`Remove ${srv.baseUrl}`}
                              size={34}
                              onPress={() => setServerToRemove(srv)}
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
                ) : null}
              </View>
            ) : null}
          </M3Card>
        </View>
      </ScrollView>

      <M3Dialog
        open={Boolean(serverToRemove)}
        title="Remove Server?"
        onClose={() => setServerToRemove(null)}
        actions={
          <>
            <M3Button title="Cancel" variant="text" onPress={() => setServerToRemove(null)} />
            <M3Button
              title="Remove"
              variant="danger"
              onPress={() => void handleConfirmRemoveServer()}
            />
          </>
        }
      >
        <Text style={[styles.dialogText, { color: palette.onSurface, fontFamily: FONTS.bodyRegular }]}>
          Remove {serverToRemove?.baseUrl} and clear its saved dashboard token, Organizer Keys, and cached wall data from this device?
        </Text>
      </M3Dialog>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  redirectScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    paddingHorizontal: 18,
    alignItems: 'center',
  },
  container: {
    width: '100%',
    maxWidth: 480,
    gap: 16,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandBadge: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTitle: {
    fontSize: 21,
    letterSpacing: -0.3,
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  mainCard: {
    gap: 14,
    padding: 22,
  },
  cardHeader: {
    gap: 4,
  },
  heading: {
    fontSize: 28,
    letterSpacing: -0.5,
  },
  subheading: {
    fontSize: 14,
    lineHeight: 20,
  },
  alertBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
  },
  alertText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginVertical: 4,
  },
  dividerLine: {
    flex: 1,
    height: 1,
  },
  dividerLabel: {
    fontSize: 10,
    letterSpacing: 0.7,
  },
  passwordlessStack: {
    gap: 10,
  },
  serverCard: {
    gap: 12,
    padding: 16,
  },
  serverHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  serverHeaderLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  serverIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  serverTitleWrap: {
    flex: 1,
    gap: 3,
  },
  serverLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  serverLabel: {
    fontSize: 14,
  },
  statusBadge: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  statusBadgeText: {
    fontSize: 11,
  },
  serverUrlText: {
    fontSize: 12,
  },
  serverChevron: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  changeLabel: {
    fontSize: 12,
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
  serverPanel: {
    gap: 12,
    paddingTop: 4,
  },
  serverQuickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  recentServersWrap: {
    gap: 8,
    paddingTop: 4,
  },
  recentServersHeading: {
    fontSize: 11,
    letterSpacing: 0.7,
  },
  recentServerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  recentServerInfo: {
    flex: 1,
    gap: 2,
  },
  recentTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  recentServerUrl: {
    fontSize: 13,
    flexShrink: 1,
  },
  recentServerMeta: {
    fontSize: 11,
  },
  dialogText: {
    fontSize: 14,
    lineHeight: 20,
  },
});
