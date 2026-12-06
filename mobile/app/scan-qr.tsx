import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  CameraView,
  useCameraPermissions,
  type BarcodeScanningResult,
} from 'expo-camera';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Camera,
  Eye,
  EyeOff,
  HelpCircle,
  KeyRound,
  Moon,
  QrCode,
  RefreshCw,
  Smartphone,
  Sun,
} from 'lucide-react-native';
import {
  OrganizerRequestError,
  ServerProbeError,
  useAppState,
} from '@/context/AppStateContext';
import { useSnackbar } from '@/context/SnackbarContext';
import { FONTS, useAppTheme } from '@/context/ThemeContext';
import { M3Button } from '@/components/ui/M3Button';
import { M3Card } from '@/components/ui/M3Card';
import { M3IconButton } from '@/components/ui/M3IconButton';
import { M3SegmentedButtons } from '@/components/ui/M3SegmentedButtons';
import { M3TextField } from '@/components/ui/M3TextField';
import {
  normalizeServerBaseUrl,
  parseAdminQrOrLink,
} from '@/lib/server-registry';

type ScanTab = 'scan' | 'manual';

function describePairingError(error: unknown): string {
  if (error instanceof ServerProbeError) {
    if (error.probe.status === 'upgrade-required') {
      const versionSuffix = error.probe.version ? ` (detected v${error.probe.version})` : '';
      return `This server is running an older version of WallWishes${versionSuffix}. Upgrade the server to v0.5.0 or newer to connect the mobile companion.`;
    }
    return error.probe.error || error.message;
  }
  if (error instanceof OrganizerRequestError) {
    if (error.status === 401 || error.status === 403) {
      return 'Invalid Organizer Key for this session, or sign in as Super-Admin on this server.';
    }
    if (error.status === 404) {
      return 'Session not found on this server. Check the Session ID and Server URL.';
    }
    return error.message;
  }
  return error instanceof Error ? error.message : 'Could not verify and connect to this wall.';
}

export default function ScanQrScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ tab?: string }>();
  const { palette, resolvedMode, preference, cyclePreference } = useAppTheme();
  const { show } = useSnackbar();
  const { activeServerUrl, pairWall } = useAppState();

  const [mode, setMode] = useState<ScanTab>(params.tab === 'manual' ? 'manual' : 'scan');
  const [permission, requestPermission] = useCameraPermissions();

  const scannedRef = useRef(false);
  const [verifyingScan, setVerifyingScan] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  const [manualInput, setManualInput] = useState('');
  const [manualServerUrl, setManualServerUrl] = useState(activeServerUrl);
  const [manualToken, setManualToken] = useState('');
  const [tokenVisible, setTokenVisible] = useState(false);
  const [manualHint, setManualHint] = useState<string | null>(null);
  const [manualError, setManualError] = useState<string | null>(null);
  const [submittingManual, setSubmittingManual] = useState(false);

  useEffect(() => {
    if (params.tab === 'manual') {
      setMode('manual');
    } else if (params.tab === 'scan') {
      setMode('scan');
    }
  }, [params.tab]);

  useEffect(() => {
    setManualServerUrl((prev) => prev || activeServerUrl);
  }, [activeServerUrl]);

  const parsedServerCheck = useMemo(
    () => normalizeServerBaseUrl(manualServerUrl),
    [manualServerUrl]
  );

  const isPlainHttp = parsedServerCheck.ok && parsedServerCheck.isPlainHttp;
  const amberBg = resolvedMode === 'dark' ? '#3B2B08' : '#FEF3C7';
  const amberBorder = resolvedMode === 'dark' ? '#854D0E' : '#F59E0B';
  const amberFg = resolvedMode === 'dark' ? '#FDE68A' : '#78350F';

  const ThemeIcon =
    preference === 'light' ? Sun : preference === 'dark' ? Moon : Smartphone;

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  };

  const resetScanner = () => {
    scannedRef.current = false;
    setScanError(null);
  };

  const handleBarCodeScanned = async (result: BarcodeScanningResult) => {
    if (scannedRef.current || verifyingScan) return;
    const raw = result.data?.trim();
    if (!raw) return;

    scannedRef.current = true;
    setScanError(null);

    const parsed = parseAdminQrOrLink(raw);
    if (!parsed) {
      setScanError('That QR code is not a WallWishes session link.');
      show('Unrecognized QR code');
      return;
    }

    if (!parsed.adminToken) {
      const targetServer = parsed.baseUrl ?? activeServerUrl;
      setManualInput(parsed.sessionId);
      setManualServerUrl(targetServer);
      setManualToken('');
      const hintMsg =
        'That looks like a public session link. Enter the Organizer Key (or sign in as Super-Admin) to manage it.';
      setManualHint(hintMsg);
      setManualError(null);
      setMode('manual');
      scannedRef.current = false;
      show(hintMsg);
      return;
    }

    setVerifyingScan(true);
    try {
      const paired = await pairWall({ rawInput: raw });
      show(`Connected to ${paired.session.title}`);
      router.replace({
        pathname: '/walls/[sessionId]',
        params: {
          sessionId: paired.session.id,
          serverUrl: paired.serverUrl,
        },
      });
    } catch (error) {
      const msg = describePairingError(error);
      setScanError(msg);
      show(msg);
    } finally {
      setVerifyingScan(false);
    }
  };

  const handleManualInputChange = (text: string) => {
    setManualInput(text);
    if (manualError) setManualError(null);
    if (manualHint) setManualHint(null);

    const parsed = parseAdminQrOrLink(text);
    if (parsed) {
      if (parsed.baseUrl) {
        setManualServerUrl(parsed.baseUrl);
      }
      if (parsed.adminToken) {
        setManualToken(parsed.adminToken);
      }
    }
  };

  const handleManualSubmit = async () => {
    if (submittingManual) return;
    setManualError(null);

    const trimmedInput = manualInput.trim();
    if (!trimmedInput) {
      setManualError('Paste an Admin link, wallwishes:// link, or enter a Session ID.');
      return;
    }

    const parsed = parseAdminQrOrLink(trimmedInput);
    if (!parsed) {
      setManualError('Could not recognize a valid Session ID or WallWishes session URL.');
      return;
    }

    const targetServer = manualServerUrl.trim() || parsed.baseUrl || activeServerUrl;
    const normalizedServer = normalizeServerBaseUrl(targetServer);
    if (!normalizedServer.ok) {
      setManualError(normalizedServer.error);
      return;
    }

    const targetToken = manualToken.trim() || parsed.adminToken || undefined;

    setSubmittingManual(true);
    try {
      const paired = await pairWall({
        sessionId: parsed.sessionId,
        serverUrl: normalizedServer.baseUrl,
        adminToken: targetToken,
      });
      show(`Connected to ${paired.session.title}`);
      router.replace({
        pathname: '/walls/[sessionId]',
        params: {
          sessionId: paired.session.id,
          serverUrl: paired.serverUrl,
        },
      });
    } catch (error) {
      const msg = describePairingError(error);
      setManualError(msg);
    } finally {
      setSubmittingManual(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.flex, { backgroundColor: palette.surface }]}
    >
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
          <M3IconButton
            accessibilityLabel="Back"
            onPress={handleBack}
            icon={<ArrowLeft size={20} color={palette.onSurface} />}
          />
          <Text
            style={[
              styles.headerTitle,
              { color: palette.onSurface, fontFamily: FONTS.brandBold },
            ]}
          >
            Pair Pledge Wall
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

      <View style={styles.segmentedWrap}>
        <M3SegmentedButtons
          value={mode}
          onChange={(next) => {
            setMode(next);
            if (next === 'scan') {
              resetScanner();
            }
          }}
          options={[
            { value: 'scan', label: 'Scan QR' },
            { value: 'manual', label: 'Enter Key / Link' },
          ]}
        />
      </View>

      {mode === 'scan' ? (
        <View
          style={[
            styles.scanBody,
            { paddingBottom: Math.max(insets.bottom, 20) + 8 },
          ]}
        >
          {!permission ? (
            <M3Card style={styles.permissionCard}>
              <ActivityIndicator size="large" color={palette.primary} />
              <Text
                style={[
                  styles.permissionDesc,
                  { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyMedium },
                ]}
              >
                Checking camera permission…
              </Text>
            </M3Card>
          ) : !permission.granted ? (
            <M3Card variant="elevated" style={styles.permissionCard}>
              <View style={[styles.cameraBadge, { backgroundColor: palette.primaryContainer }]}>
                <Camera size={28} color={palette.onPrimaryContainer} />
              </View>
              <Text
                style={[
                  styles.permissionTitle,
                  { color: palette.onSurface, fontFamily: FONTS.brandBold },
                ]}
              >
                Camera Access Required
              </Text>
              <Text
                style={[
                  styles.permissionDesc,
                  { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
                ]}
              >
                Allow camera access to scan a Session&apos;s Private Admin QR code or Session Access Card.
              </Text>
              <View style={styles.permissionButtons}>
                {permission.canAskAgain ? (
                  <M3Button
                    title="Enable Camera"
                    variant="filled"
                    onPress={() => void requestPermission()}
                    icon={<Camera size={16} color={palette.onPrimary} />}
                  />
                ) : (
                  <M3Button
                    title="Open Device Settings"
                    variant="filled"
                    onPress={() => void Linking.openSettings()}
                    icon={<Camera size={16} color={palette.onPrimary} />}
                  />
                )}
                <M3Button
                  title="Enter Key / Link Instead"
                  variant="outlined"
                  onPress={() => setMode('manual')}
                  icon={<KeyRound size={16} color={palette.primary} />}
                />
              </View>
            </M3Card>
          ) : (
            <View style={styles.cameraShell}>
              <View
                style={[
                  styles.cameraViewport,
                  {
                    backgroundColor: '#0B0B10',
                    borderColor: palette.outlineVariant,
                  },
                ]}
              >
                <CameraView
                  style={StyleSheet.absoluteFill}
                  facing="back"
                  barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                  onBarcodeScanned={
                    verifyingScan || Boolean(scanError)
                      ? undefined
                      : (res) => void handleBarCodeScanned(res)
                  }
                />

                <View style={[StyleSheet.absoluteFill, styles.overlay]} pointerEvents="none">
                  <View style={[styles.viewfinder, { borderColor: palette.primary }]} />
                  <View style={styles.overlayPill}>
                    <QrCode size={15} color="#FFFFFF" />
                    <Text style={[styles.overlayText, { fontFamily: FONTS.bodyBold }]}>
                      Align Private Admin QR inside the frame
                    </Text>
                  </View>
                </View>

                {verifyingScan ? (
                  <View style={[StyleSheet.absoluteFill, styles.verifyingOverlay]}>
                    <ActivityIndicator size="large" color="#FFFFFF" />
                    <Text style={[styles.verifyingText, { fontFamily: FONTS.bodyBold }]}>
                      Verifying Organizer Key…
                    </Text>
                  </View>
                ) : null}
              </View>

              {scanError ? (
                <M3Card
                  style={[
                    styles.scanErrorCard,
                    {
                      backgroundColor: palette.errorContainer,
                      borderColor: palette.error,
                    },
                  ]}
                >
                  <View style={styles.errorRow}>
                    <AlertCircle size={18} color={palette.onErrorContainer} />
                    <Text
                      style={[
                        styles.errorText,
                        { color: palette.onErrorContainer, fontFamily: FONTS.bodyMedium },
                      ]}
                    >
                      {scanError}
                    </Text>
                  </View>
                  <View style={styles.scanErrorActions}>
                    <M3Button
                      title="Scan Again"
                      size="sm"
                      variant="filled"
                      onPress={resetScanner}
                      icon={<RefreshCw size={14} color={palette.onPrimary} />}
                    />
                    <M3Button
                      title="Enter Manually"
                      size="sm"
                      variant="outlined"
                      onPress={() => setMode('manual')}
                    />
                  </View>
                </M3Card>
              ) : (
                <M3Card style={styles.scanTipCard}>
                  <Text
                    style={[
                      styles.scanTipText,
                      { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
                    ]}
                  >
                    Scan the Private Admin QR from the web Dashboard or a saved Session Access Card PNG.
                  </Text>
                </M3Card>
              )}
            </View>
          )}
        </View>
      ) : (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.manualScroll,
            { paddingBottom: Math.max(insets.bottom, 24) + 16 },
          ]}
        >
          <M3Card variant="elevated" style={styles.manualCard}>
            <View style={styles.manualHeader}>
              <Text
                style={[
                  styles.manualTitle,
                  { color: palette.onSurface, fontFamily: FONTS.brandBold },
                ]}
              >
                Join with Session ID or Link
              </Text>
              <Text
                style={[
                  styles.manualSubtitle,
                  { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
                ]}
              >
                Paste a full Admin Console link, a wallwishes:// link, or type a Session ID and Organizer Key.
              </Text>
            </View>

            {manualHint ? (
              <View
                style={[
                  styles.infoBanner,
                  {
                    backgroundColor: palette.secondaryContainer,
                    borderColor: palette.outlineVariant,
                  },
                ]}
              >
                <AlertCircle size={17} color={palette.onSecondaryContainer} />
                <Text
                  style={[
                    styles.infoText,
                    { color: palette.onSecondaryContainer, fontFamily: FONTS.bodyMedium },
                  ]}
                >
                  {manualHint}
                </Text>
              </View>
            ) : null}

            {manualError ? (
              <View
                style={[
                  styles.infoBanner,
                  {
                    backgroundColor: palette.errorContainer,
                    borderColor: palette.error,
                  },
                ]}
              >
                <AlertCircle size={17} color={palette.onErrorContainer} />
                <Text
                  style={[
                    styles.infoText,
                    { color: palette.onErrorContainer, fontFamily: FONTS.bodyMedium },
                  ]}
                >
                  {manualError}
                </Text>
              </View>
            ) : null}

            <M3TextField
              label="Admin URL, wallwishes:// Link, or Session ID"
              placeholder="e.g. k7m4p9x2 or https://.../s/k7m4p9x2/admin?token=..."
              value={manualInput}
              onChangeText={handleManualInputChange}
              autoCapitalize="none"
              autoCorrect={false}
              multiline
              numberOfLines={2}
              supportingText="Pasting a full Admin link automatically fills Server URL and Organizer Key below."
            />

            <M3TextField
              label="Server URL"
              placeholder="https://app.jczr.dev/wallwishes"
              value={manualServerUrl}
              onChangeText={(text) => {
                setManualServerUrl(text);
                if (manualError) setManualError(null);
              }}
              keyboardType="url"
              autoCapitalize="none"
              autoCorrect={false}
            />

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
                  Plain http:// is unencrypted. Use only on trusted private/LAN networks.
                </Text>
              </View>
            ) : null}

            <M3TextField
              label="Organizer Key (Optional for Super-Admins)"
              placeholder="Paste Organizer Key"
              value={manualToken}
              onChangeText={(text) => {
                setManualToken(text);
                if (manualError) setManualError(null);
              }}
              secureTextEntry={!tokenVisible}
              autoCapitalize="none"
              autoCorrect={false}
              supportingText="Leave blank only if you are already signed in as Super-Admin on this server."
              rightAccessory={
                <M3IconButton
                  accessibilityLabel={tokenVisible ? 'Hide Organizer Key' : 'Show Organizer Key'}
                  size={34}
                  onPress={() => setTokenVisible((prev) => !prev)}
                  icon={
                    tokenVisible ? (
                      <EyeOff size={18} color={palette.onSurfaceVariant} />
                    ) : (
                      <Eye size={18} color={palette.onSurfaceVariant} />
                    )
                  }
                />
              }
            />

            <M3Button
              title={submittingManual ? 'Verifying…' : 'Verify & Open Admin'}
              variant="filled"
              loading={submittingManual}
              onPress={() => void handleManualSubmit()}
              icon={<KeyRound size={16} color={palette.onPrimary} />}
            />
          </M3Card>
        </ScrollView>
      )}
    </KeyboardAvoidingView>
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
    paddingHorizontal: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
  },
  topLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  headerTitle: {
    fontSize: 19,
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  segmentedWrap: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
    maxWidth: 520,
    width: '100%',
    alignSelf: 'center',
  },
  scanBody: {
    flex: 1,
    paddingHorizontal: 16,
    maxWidth: 520,
    width: '100%',
    alignSelf: 'center',
    justifyContent: 'center',
  },
  permissionCard: {
    alignItems: 'center',
    gap: 14,
    padding: 24,
  },
  cameraBadge: {
    width: 60,
    height: 60,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  permissionTitle: {
    fontSize: 20,
    textAlign: 'center',
  },
  permissionDesc: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  permissionButtons: {
    width: '100%',
    gap: 10,
    marginTop: 4,
  },
  cameraShell: {
    flex: 1,
    gap: 12,
  },
  cameraViewport: {
    flex: 1,
    minHeight: 320,
    borderRadius: 28,
    borderWidth: 1,
    overflow: 'hidden',
  },
  overlay: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 18,
    padding: 20,
  },
  viewfinder: {
    width: 220,
    height: 220,
    borderRadius: 28,
    borderWidth: 3,
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  overlayPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.68)',
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  overlayText: {
    color: '#FFFFFF',
    fontSize: 12,
  },
  verifyingOverlay: {
    backgroundColor: 'rgba(0,0,0,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  verifyingText: {
    color: '#FFFFFF',
    fontSize: 15,
  },
  scanErrorCard: {
    gap: 12,
    padding: 16,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  scanErrorActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  scanTipCard: {
    padding: 14,
  },
  scanTipText: {
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
  },
  manualScroll: {
    paddingHorizontal: 16,
    paddingTop: 6,
    alignItems: 'center',
  },
  manualCard: {
    width: '100%',
    maxWidth: 520,
    gap: 14,
    padding: 20,
  },
  manualHeader: {
    gap: 4,
  },
  manualTitle: {
    fontSize: 20,
  },
  manualSubtitle: {
    fontSize: 13,
    lineHeight: 19,
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
  },
  infoText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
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
});
