import React, { useMemo, useState } from 'react';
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
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import {
  AlertCircle,
  ArrowLeft,
  Bell,
  BellOff,
  FileSpreadsheet,
  HelpCircle,
  Image as ImageIcon,
  KeyRound,
  Monitor,
  PenTool,
  QrCode,
  ScanQrCode,
  Settings,
  Sun,
  SunMoon,
  Moon,
} from 'lucide-react-native';
import { normalizeServerBaseUrl } from '@wallwishes/url';
import { BackgroundTab } from '@/components/admin/BackgroundTab';
import { ExportsTab } from '@/components/admin/ExportsTab';
import { ModerationTab } from '@/components/admin/ModerationTab';
import { SettingsTab } from '@/components/admin/SettingsTab';
import { ShareTab } from '@/components/admin/ShareTab';
import { ConnectionBanner } from '@/components/ui/ConnectionBanner';
import { M3Button } from '@/components/ui/M3Button';
import { M3Card } from '@/components/ui/M3Card';
import { M3IconButton } from '@/components/ui/M3IconButton';
import { useAppState } from '@/context/AppStateContext';
import { useSnackbar } from '@/context/SnackbarContext';
import { FONTS, useAppTheme } from '@/context/ThemeContext';
import { useWallAdmin, WallAdminProvider } from '@/context/WallAdminContext';

type AdminTab = 'pledges' | 'exports' | 'share' | 'settings' | 'background';

const TABS: ReadonlyArray<{ id: AdminTab; label: string }> = [
  { id: 'pledges', label: 'Pledges' },
  { id: 'exports', label: 'Exports' },
  { id: 'share', label: 'Share' },
  { id: 'settings', label: 'Settings' },
  { id: 'background', label: 'Background' },
];

function WallAdminScreenContent() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { palette, preference, cyclePreference } = useAppTheme();
  const { show } = useSnackbar();
  const {
    sessionId,
    serverUrl,
    session,
    pledges,
    access,
    connectionStatus,
    cachedAt,
    loading,
    pendingAlertsEnabled,
    setPendingAlertsEnabled,
    resync,
  } = useWallAdmin();

  const [activeTab, setActiveTab] = useState<AdminTab>('pledges');

  const pendingCount = useMemo(
    () => pledges.filter((p) => p.moderation_status === 'pending').length,
    [pledges]
  );

  const cleanBase = serverUrl.replace(/\/+$/, '');
  const statusDotColor = connectionStatus === 'live' ? '#16A34A' : '#F59E0B';
  const statusLabel =
    connectionStatus === 'live'
      ? 'Live'
      : connectionStatus === 'reconnecting'
        ? 'Offline'
        : 'Connecting';

  const openExternal = async (path: string) => {
    try {
      await WebBrowser.openBrowserAsync(`${cleanBase}${path}`);
    } catch {
      show('Could not open browser');
    }
  };

  const renderThemeIcon = () => {
    if (preference === 'dark') return <Moon size={18} color={palette.onSurface} />;
    if (preference === 'light') return <Sun size={18} color={palette.onSurface} />;
    return <SunMoon size={18} color={palette.onSurface} />;
  };

  const renderTabIcon = (id: AdminTab, active: boolean) => {
    const color = active ? palette.onSecondaryContainer : palette.onSurfaceVariant;
    switch (id) {
      case 'pledges':
        return <PenTool size={15} color={color} />;
      case 'exports':
        return <FileSpreadsheet size={15} color={color} />;
      case 'share':
        return <QrCode size={15} color={color} />;
      case 'settings':
        return <Settings size={15} color={color} />;
      case 'background':
        return <ImageIcon size={15} color={color} />;
    }
  };

  const renderBody = () => {
    if (access === 'revoked') {
      return (
        <View style={styles.stateWrap}>
          <M3Card variant="elevated" style={styles.stateCard}>
            <View style={[styles.stateIconBox, { backgroundColor: palette.errorContainer }]}>
              <KeyRound size={26} color={palette.onErrorContainer} />
            </View>
            <Text style={[styles.stateTitle, { color: palette.onSurface, fontFamily: FONTS.brandBold }]}>
              Admin Access Revoked or Expired
            </Text>
            <Text
              style={[
                styles.stateBody,
                { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
              ]}
            >
              The Organizer Key for this wall was rotated or is no longer valid, or your dashboard
              session expired. Scan the updated Admin QR code to reconnect.
            </Text>
            <View style={styles.stateActions}>
              <M3Button
                title="Scan New Admin QR"
                variant="filled"
                onPress={() => router.push('/scan-qr')}
                icon={<ScanQrCode size={16} color={palette.onPrimary} />}
              />
              <M3Button
                title="Back to Walls"
                variant="outlined"
                onPress={() => router.replace('/walls')}
                icon={<ArrowLeft size={16} color={palette.primary} />}
              />
            </View>
          </M3Card>
        </View>
      );
    }

    if (access === 'missing') {
      return (
        <View style={styles.stateWrap}>
          <M3Card variant="elevated" style={styles.stateCard}>
            <View style={[styles.stateIconBox, { backgroundColor: palette.errorContainer }]}>
              <AlertCircle size={26} color={palette.onErrorContainer} />
            </View>
            <Text style={[styles.stateTitle, { color: palette.onSurface, fontFamily: FONTS.brandBold }]}>
              Session Not Found
            </Text>
            <Text
              style={[
                styles.stateBody,
                { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
              ]}
            >
              This pledge wall was deleted or could not be found on the connected server.
            </Text>
            <M3Button
              title="Back to Walls"
              variant="filled"
              onPress={() => router.replace('/walls')}
              icon={<ArrowLeft size={16} color={palette.onPrimary} />}
            />
          </M3Card>
        </View>
      );
    }

    if (loading && !session) {
      return (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={palette.primary} />
          <Text
            style={[
              styles.loadingText,
              { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyMedium },
            ]}
          >
            Connecting to wall console…
          </Text>
        </View>
      );
    }

    if (!session) {
      return (
        <View style={styles.stateWrap}>
          <ConnectionBanner status={connectionStatus} cachedAt={cachedAt} onRetry={() => void resync()} />
          <M3Card style={styles.stateCard}>
            <Text style={[styles.stateTitle, { color: palette.onSurface, fontFamily: FONTS.brandBold }]}>
              Unable to Load Wall
            </Text>
            <Text
              style={[
                styles.stateBody,
                { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
              ]}
            >
              No offline cache is saved for this wall yet. Reconnect to Wi-Fi and retry.
            </Text>
            <View style={styles.stateActions}>
              <M3Button title="Retry" variant="filled" onPress={() => void resync()} />
              <M3Button
                title="Back to Walls"
                variant="outlined"
                onPress={() => router.replace('/walls')}
              />
            </View>
          </M3Card>
        </View>
      );
    }

    return (
      <>
        {/* Live Connection Banner */}
        {connectionStatus !== 'live' && (
          <View style={styles.bannerWrap}>
            <ConnectionBanner
              status={connectionStatus}
              cachedAt={cachedAt}
              onRetry={() => void resync()}
            />
          </View>
        )}

        {/* 5-Tab Bar */}
        <View
          style={[
            styles.tabBarWrap,
            {
              borderBottomColor: palette.outlineVariant,
              backgroundColor: palette.surfaceContainerLow,
            },
          ]}
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tabBarContent}
          >
            {TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <Pressable
                  key={tab.id}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  onPress={() => setActiveTab(tab.id)}
                  style={[
                    styles.tabItem,
                    active && {
                      backgroundColor: palette.secondaryContainer,
                      borderColor: palette.primary,
                    },
                    !active && {
                      borderColor: 'transparent',
                    },
                  ]}
                >
                  {renderTabIcon(tab.id, active)}
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.tabLabel,
                      {
                        color: active ? palette.onSecondaryContainer : palette.onSurfaceVariant,
                        fontFamily: active ? FONTS.bodyBold : FONTS.bodyMedium,
                      },
                    ]}
                  >
                    {tab.label}
                  </Text>
                  {tab.id === 'pledges' && pendingCount > 0 && (
                    <View style={[styles.pendingBadge, { backgroundColor: palette.primary }]}>
                      <Text
                        style={[
                          styles.pendingBadgeText,
                          { color: palette.onPrimary, fontFamily: FONTS.bodyBold },
                        ]}
                      >
                        {pendingCount}
                      </Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* Active Tab Body */}
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.flex}
        >
          <ScrollView
            style={styles.flex}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[
              styles.scrollContent,
              { paddingBottom: Math.max(insets.bottom, 20) + 16 },
            ]}
          >
            {activeTab === 'pledges' && <ModerationTab />}
            {activeTab === 'exports' && <ExportsTab />}
            {activeTab === 'share' && <ShareTab />}
            {activeTab === 'settings' && <SettingsTab />}
            {activeTab === 'background' && <BackgroundTab />}
          </ScrollView>
        </KeyboardAvoidingView>
      </>
    );
  };

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[styles.safe, { backgroundColor: palette.background }]}
    >
      {/* Top App Bar */}
      <View
        style={[
          styles.topBar,
          {
            backgroundColor: palette.surface,
            borderBottomColor: palette.outlineVariant,
          },
        ]}
      >
        <View style={styles.topBarRow}>
          <M3IconButton
            accessibilityLabel="Back to Walls"
            onPress={() => router.replace('/walls')}
            icon={<ArrowLeft size={20} color={palette.onSurface} />}
          />

          <View style={styles.titleBlock}>
            <Text
              numberOfLines={1}
              style={[styles.topTitle, { color: palette.onSurface, fontFamily: FONTS.brandBold }]}
            >
              {session?.title || `Wall ${sessionId}`}
            </Text>
            <View style={styles.badgeRow}>
              <View style={[styles.idBadge, { backgroundColor: palette.primaryContainer }]}>
                <Text
                  style={[
                    styles.idBadgeText,
                    { color: palette.onPrimaryContainer, fontFamily: FONTS.bodyBold },
                  ]}
                >
                  {sessionId}
                </Text>
              </View>
              <View style={styles.statusWrap}>
                <View style={[styles.statusDot, { backgroundColor: statusDotColor }]} />
                <Text
                  style={[
                    styles.statusText,
                    { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyMedium },
                  ]}
                >
                  {statusLabel}
                </Text>
              </View>
              {session?.archived_at ? (
                <View style={[styles.archivedPill, { backgroundColor: palette.surfaceContainerHighest }]}>
                  <Text
                    style={[
                      styles.archivedText,
                      { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyBold },
                    ]}
                  >
                    Archived
                  </Text>
                </View>
              ) : null}
            </View>
          </View>

          <View style={styles.topActions}>
            <M3IconButton
              accessibilityLabel={
                pendingAlertsEnabled
                  ? 'Disable pending pledge alerts'
                  : 'Enable pending pledge alerts'
              }
              variant={pendingAlertsEnabled ? 'tonal' : 'standard'}
              size={36}
              onPress={() => {
                const next = !pendingAlertsEnabled;
                setPendingAlertsEnabled(next);
                show(next ? 'Pending pledge alerts enabled' : 'Pending pledge alerts muted');
              }}
              icon={
                pendingAlertsEnabled ? (
                  <Bell size={17} color={palette.onSecondaryContainer} />
                ) : (
                  <BellOff size={17} color={palette.onSurfaceVariant} />
                )
              }
            />
            <M3IconButton
              accessibilityLabel="Help guide"
              size={36}
              onPress={() => router.push('/help')}
              icon={<HelpCircle size={18} color={palette.onSurface} />}
            />
            <M3IconButton
              accessibilityLabel={`Theme: ${preference}. Tap to cycle`}
              size={36}
              onPress={cyclePreference}
              icon={renderThemeIcon()}
            />
          </View>
        </View>

        {access === 'active' && session ? (
          <View style={styles.launchStrip}>
            <M3Button
              title="Open Kiosk"
              size="xs"
              variant="tonal"
              onPress={() => void openExternal(`/s/${sessionId}/pledge`)}
              icon={<PenTool size={13} color={palette.onSecondaryContainer} />}
              style={styles.launchStripBtn}
            />
            <M3Button
              title="Open Showcase"
              size="xs"
              variant="outlined"
              onPress={() => void openExternal(`/s/${sessionId}/showcase`)}
              icon={<Monitor size={13} color={palette.primary} />}
              style={styles.launchStripBtn}
            />
          </View>
        ) : null}
      </View>

      {renderBody()}
    </SafeAreaView>
  );
}

export default function WallAdminScreen() {
  const { activeServerUrl } = useAppState();
  const { sessionId: rawSessionId, serverUrl: rawServerUrl } = useLocalSearchParams<{
    sessionId: string;
    serverUrl?: string;
  }>();

  const sessionId = Array.isArray(rawSessionId)
    ? (rawSessionId[0] ?? '')
    : (rawSessionId ?? '');
  const rawServerParam = Array.isArray(rawServerUrl) ? rawServerUrl[0] : rawServerUrl;
  const candidateServer =
    typeof rawServerParam === 'string' && rawServerParam.trim()
      ? rawServerParam.trim()
      : activeServerUrl;
  const normalized = normalizeServerBaseUrl(candidateServer);
  const serverUrl = normalized.ok ? normalized.baseUrl : activeServerUrl;

  return (
    <WallAdminProvider sessionId={sessionId} serverUrl={serverUrl}>
      <WallAdminScreenContent />
    </WallAdminProvider>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  topBar: {
    borderBottomWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 8,
  },
  topBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  titleBlock: {
    flex: 1,
    gap: 3,
  },
  topTitle: {
    fontSize: 17,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  idBadge: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  idBadgeText: {
    fontSize: 11,
    letterSpacing: 0.5,
  },
  statusWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusText: {
    fontSize: 11,
  },
  archivedPill: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  archivedText: {
    fontSize: 10,
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  launchStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 6,
  },
  launchStripBtn: {
    flex: 1,
  },
  bannerWrap: {
    paddingHorizontal: 14,
    paddingTop: 12,
  },
  tabBarWrap: {
    borderBottomWidth: 1,
    paddingVertical: 8,
  },
  tabBarContent: {
    paddingHorizontal: 14,
    gap: 8,
  },
  tabItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  tabLabel: {
    fontSize: 13,
  },
  pendingBadge: {
    borderRadius: 999,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pendingBadgeText: {
    fontSize: 11,
  },
  scrollContent: {
    padding: 16,
  },
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    padding: 24,
  },
  loadingText: {
    fontSize: 14,
  },
  stateWrap: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
    gap: 14,
  },
  stateCard: {
    alignItems: 'center',
    gap: 12,
    padding: 24,
  },
  stateIconBox: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stateTitle: {
    fontSize: 20,
    textAlign: 'center',
  },
  stateBody: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  stateActions: {
    width: '100%',
    gap: 10,
    paddingTop: 4,
  },
});
