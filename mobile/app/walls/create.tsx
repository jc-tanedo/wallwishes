import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  HelpCircle,
  KeyRound,
  Moon,
  Palette,
  QrCode,
  Shield,
  Smartphone,
  Sun,
} from 'lucide-react-native';
import { DEFAULT_PLEDGE_STATEMENT, SESSION_PRESETS } from '@wallwishes/session-config';
import {
  DEFAULT_ENGAGEMENT_CONFIG,
  DEFAULT_FIELDS_CONFIG,
  DEFAULT_KIOSK_CONFIG,
  WALL_STYLE_OPTIONS,
  engagementConfigSchema,
  kioskConfigSchema,
  type EngagementConfig,
  type FieldsConfig,
  type KioskConfig,
  type SessionAdmin,
  type ThemeMode,
} from '@wallwishes/types';
import { useAppState } from '@/context/AppStateContext';
import { useSnackbar } from '@/context/SnackbarContext';
import { FONTS, useAppTheme } from '@/context/ThemeContext';
import { ImageUploadCard } from '@/components/ui/ImageUploadCard';
import { M3Button } from '@/components/ui/M3Button';
import { M3Card } from '@/components/ui/M3Card';
import { M3Chip } from '@/components/ui/M3Chip';
import { M3IconButton } from '@/components/ui/M3IconButton';
import { M3SegmentedButtons } from '@/components/ui/M3SegmentedButtons';
import { M3SwitchRow } from '@/components/ui/M3SwitchRow';
import { M3TextField } from '@/components/ui/M3TextField';
import { SeedColorPicker } from '@/components/ui/SeedColorPicker';
import { SessionAccessModal } from '@/components/ui/SessionAccessModal';
import {
  SessionEngagementSection,
  SessionIntakeSection,
  SessionSafetySection,
  WallStyleSelector,
} from '@/components/ui/SessionSettingsSections';
import { DEFAULT_M3_SEED_COLOR } from '@/lib/m3-theme';

type PresetKey = keyof typeof SESSION_PRESETS;
type SectionKey = 'branding' | 'intake' | 'engagement' | 'safety';

const PRESET_OPTIONS: ReadonlyArray<{
  id: PresetKey;
  label: string;
  description: string;
}> = [
  {
    id: 'standard',
    label: 'Standard Event',
    description: 'Open signing wall with floating ink and instant live reveal.',
  },
  {
    id: 'keynote',
    label: 'Moderated Keynote',
    description: 'Pre-moderation queue, kiosk lock, attract screen, and message ticker.',
  },
  {
    id: 'goal',
    label: 'Pledge Goal Drive',
    description: 'Live goal progress bar, milestone celebrations, and crisp paper cards.',
  },
  {
    id: 'board',
    label: 'Organic Collage Board',
    description: 'Natural collage layout, idle attract screen, and signature-only cards.',
  },
];

export default function CreateWallScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { palette, preference, cyclePreference, setSeedColor: setAppSeedColor } = useAppTheme();
  const { show } = useSnackbar();
  const { ready, activeServerUrl, bearerToken, getApiClient, rememberWall } = useAppState();

  const [activePreset, setActivePreset] = useState<PresetKey>('standard');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [pledgeStatement, setPledgeStatement] = useState(DEFAULT_PLEDGE_STATEMENT);
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(null);
  const [seedColor, setSeedColor] = useState(DEFAULT_M3_SEED_COLOR);
  const [defaultTheme, setDefaultTheme] = useState<ThemeMode>('light');
  const [floatingSignatures, setFloatingSignatures] = useState(true);
  const [showShowcaseHeader, setShowShowcaseHeader] = useState(false);
  const [showPledgeNames, setShowPledgeNames] = useState(true);
  const [requireModeration, setRequireModeration] = useState(false);
  const [kioskConfig, setKioskConfig] = useState<KioskConfig>(DEFAULT_KIOSK_CONFIG);
  const [engagementConfig, setEngagementConfig] = useState<EngagementConfig>(
    DEFAULT_ENGAGEMENT_CONFIG
  );
  const [fieldsConfig, setFieldsConfig] = useState<FieldsConfig>(DEFAULT_FIELDS_CONFIG);
  const [customIntakeLabels, setCustomIntakeLabels] = useState(false);

  const [openSections, setOpenSections] = useState<Record<SectionKey, boolean>>({
    branding: false,
    intake: false,
    engagement: false,
    safety: false,
  });

  const [creating, setCreating] = useState(false);
  const [accessModalOpen, setAccessModalOpen] = useState(false);
  const [createdResult, setCreatedResult] = useState<{
    session: SessionAdmin;
    adminToken: string;
  } | null>(null);

  const ThemeIcon =
    preference === 'light' ? Sun : preference === 'dark' ? Moon : Smartphone;

  const selectedPresetMeta = useMemo(
    () => PRESET_OPTIONS.find((item) => item.id === activePreset) ?? PRESET_OPTIONS[0],
    [activePreset]
  );

  const toggleSection = (key: SectionKey) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const applyPreset = (name: PresetKey) => {
    const preset = SESSION_PRESETS[name];
    setActivePreset(name);
    setFloatingSignatures(preset.floating_signatures);
    setShowShowcaseHeader(preset.show_showcase_header);
    setShowPledgeNames(preset.show_pledge_names);
    setRequireModeration(preset.require_moderation);
    setKioskConfig({ ...preset.kiosk_config });
    setEngagementConfig({ ...preset.engagement_config });
  };

  const updateFieldConfig = (
    key: keyof FieldsConfig,
    change: Partial<FieldsConfig[keyof FieldsConfig]>
  ) => {
    setFieldsConfig((prev) => ({
      ...prev,
      [key]: { ...prev[key], ...change },
    }));
  };

  const handleSeedChange = (hex: string) => {
    setSeedColor(hex);
    setAppSeedColor(hex);
  };

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/walls');
    }
  };

  const handleCreate = async () => {
    if (creating) return;

    const parsedKiosk = kioskConfigSchema.safeParse(kioskConfig);
    if (!parsedKiosk.success) {
      setOpenSections((prev) => ({ ...prev, safety: true }));
      show(parsedKiosk.error.issues[0]?.message || 'Check kiosk safety settings');
      return;
    }

    const parsedEngagement = engagementConfigSchema.safeParse(engagementConfig);
    if (!parsedEngagement.success) {
      setOpenSections((prev) => ({ ...prev, engagement: true }));
      show(parsedEngagement.error.issues[0]?.message || 'Check engagement settings');
      return;
    }

    const blankField = (['organization', 'email', 'phone', 'message'] as const).find(
      (k) => fieldsConfig[k].enabled && !fieldsConfig[k].label.trim()
    );
    if (blankField) {
      setOpenSections((prev) => ({ ...prev, intake: true }));
      setCustomIntakeLabels(true);
      show('Enabled intake field labels cannot be blank');
      return;
    }

    setCreating(true);
    try {
      const api = await getApiClient(activeServerUrl);
      const created = await api.createSession({
        title: title.trim() || undefined,
        subtitle: subtitle.trim(),
        pledge_statement: pledgeStatement.trim() || undefined,
        logo_data_url: logoDataUrl,
        seed_color: seedColor,
        default_theme: defaultTheme,
        floating_signatures: floatingSignatures,
        show_showcase_header: showShowcaseHeader,
        show_pledge_names: showPledgeNames,
        require_moderation: requireModeration,
        kiosk_config: parsedKiosk.data,
        engagement_config: parsedEngagement.data,
        fields_config: fieldsConfig,
      });

      await rememberWall(activeServerUrl, {
        sessionId: created.session.id,
        title: created.session.title,
        seedColor: created.session.seed_color,
        archivedAt: created.session.archived_at,
        adminToken: created.adminToken,
      });

      setCreatedResult(created);
      setAccessModalOpen(true);
      show('Pledge wall created and saved');
    } catch (error) {
      show(error instanceof Error ? error.message : 'Failed to create pledge wall');
    } finally {
      setCreating(false);
    }
  };

  const currentWallStyle = engagementConfig.wall_style ?? 'classic';
  const isThemedStyle = currentWallStyle !== 'classic';
  const wallStyleLabel =
    WALL_STYLE_OPTIONS.find((opt) => opt.value === currentWallStyle)?.label ?? 'Classic';
  const brandingSummary = [
    logoDataUrl ? 'Logo' : null,
    isThemedStyle ? wallStyleLabel : floatingSignatures ? 'Floating ink' : 'Paper cards',
    engagementConfig.wall_layout === 'collage' ? 'Collage' : 'Grid',
    defaultTheme === 'dark' ? 'Dark' : 'Light',
  ]
    .filter(Boolean)
    .join(' · ');

  const activeIntakeCount = (['organization', 'email', 'phone', 'message'] as const).filter(
    (k) => fieldsConfig[k].enabled
  ).length;
  const intakeSummary = activeIntakeCount === 0 ? 'Signature + Name' : `${activeIntakeCount} active`;

  const engagementSummary =
    [
      engagementConfig.keepsake_enabled ? 'Keepsake' : null,
      engagementConfig.goal_enabled ? `Goal ${engagementConfig.goal_target}` : null,
      engagementConfig.show_message_ticker ? 'Ticker' : null,
    ]
      .filter(Boolean)
      .join(' · ') || 'Minimal';

  const safetySummary =
    [
      requireModeration ? 'Pre-moderation' : null,
      kioskConfig.lock_enabled
        ? kioskConfig.unlock_pin.trim()
          ? 'PIN lock'
          : 'Hold lock'
        : null,
      kioskConfig.attract_enabled ? `Attract ${kioskConfig.attract_idle_seconds}s` : null,
    ]
      .filter(Boolean)
      .join(' · ') || 'Open kiosk';

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.flex, { backgroundColor: palette.surface }]}
    >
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
            Create Pledge Wall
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

      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 24) + 20 },
        ]}
      >
        <View style={styles.container}>
          {ready && !bearerToken ? (
            <M3Card variant="elevated" style={styles.authGuardCard}>
              <Text
                style={[
                  styles.sectionTitle,
                  { color: palette.onSurface, fontFamily: FONTS.brandBold },
                ]}
              >
                Dashboard Sign-In Required
              </Text>
              <Text
                style={[
                  styles.helperText,
                  { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
                ]}
              >
                Sign in with an Organizer or Super-Admin dashboard password on this server to create new pledge walls.
              </Text>
              <M3Button
                title="Sign in with Password"
                variant="filled"
                onPress={() => router.replace('/?mode=login')}
                icon={<KeyRound size={16} color={palette.onPrimary} />}
              />
            </M3Card>
          ) : (
            <>
              {createdResult ? (
                <M3Card
                  style={[
                    styles.createdBanner,
                    {
                      backgroundColor: palette.primaryContainer,
                      borderColor: palette.primary,
                    },
                  ]}
                >
                  <View style={styles.createdHeader}>
                    <Check size={18} color={palette.onPrimaryContainer} />
                    <Text
                      style={[
                        styles.createdTitle,
                        { color: palette.onPrimaryContainer, fontFamily: FONTS.brandBold },
                      ]}
                    >
                      Created “{createdResult.session.title}” ({createdResult.session.id})
                    </Text>
                  </View>
                  <View style={styles.createdActions}>
                    <M3Button
                      title="QRs & Access Card"
                      size="xs"
                      variant="filled"
                      onPress={() => setAccessModalOpen(true)}
                      icon={<QrCode size={13} color={palette.onPrimary} />}
                    />
                    <M3Button
                      title="Open Admin Console"
                      size="xs"
                      variant="tonal"
                      onPress={() =>
                        router.replace({
                          pathname: '/walls/[sessionId]',
                          params: {
                            sessionId: createdResult.session.id,
                            serverUrl: activeServerUrl,
                          },
                        })
                      }
                      icon={<Shield size={13} color={palette.onSecondaryContainer} />}
                    />
                    <M3Button
                      title="Back to Walls"
                      size="xs"
                      variant="outlined"
                      onPress={() => router.replace('/walls')}
                    />
                  </View>
                </M3Card>
              ) : null}

              {/* Quick Event Presets */}
              <M3Card style={styles.card}>
                <Text
                  style={[
                    styles.eyebrow,
                    { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyBold },
                  ]}
                >
                  QUICK EVENT PRESETS
                </Text>
                <View style={styles.presetRow}>
                  {PRESET_OPTIONS.map((preset) => (
                    <M3Chip
                      key={preset.id}
                      label={preset.label}
                      selected={activePreset === preset.id}
                      onPress={() => applyPreset(preset.id)}
                    />
                  ))}
                </View>
                <Text
                  style={[
                    styles.helperText,
                    { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
                  ]}
                >
                  {selectedPresetMeta.description}
                </Text>
              </M3Card>

              {/* Core Title / Subtitle / Statement */}
              <M3Card variant="elevated" style={styles.card}>
                <Text
                  style={[
                    styles.sectionTitle,
                    { color: palette.onSurface, fontFamily: FONTS.brandBold },
                  ]}
                >
                  Event Details
                </Text>
                <M3TextField
                  label="Event Title (Optional)"
                  placeholder="Community Pledge Wall"
                  maxLength={120}
                  value={title}
                  onChangeText={setTitle}
                />
                <M3TextField
                  label="Host / Subtitle (Optional)"
                  placeholder="e.g. Innovation Summit 2026"
                  maxLength={160}
                  value={subtitle}
                  onChangeText={setSubtitle}
                />
                <M3TextField
                  label="Pledge Statement (Optional)"
                  placeholder={DEFAULT_PLEDGE_STATEMENT}
                  multiline
                  numberOfLines={2}
                  maxLength={320}
                  value={pledgeStatement}
                  onChangeText={setPledgeStatement}
                />
              </M3Card>

              {/* Collapsible Section: Branding & Theme */}
              <CollapsibleSection
                icon={<Palette size={17} color={palette.primary} />}
                title="Branding & Theme"
                description="Logo, Material 3 seed color, display theme, and card styling"
                summary={brandingSummary}
                open={openSections.branding}
                onToggle={() => toggleSection('branding')}
              >
                <ImageUploadCard kind="logo" value={logoDataUrl} onChange={setLogoDataUrl} />
                <SeedColorPicker value={seedColor} onChange={handleSeedChange} />

                <View style={styles.fieldGroup}>
                  <Text
                    style={[
                      styles.groupLabel,
                      { color: palette.onSurface, fontFamily: FONTS.bodyBold },
                    ]}
                  >
                    Default Display Theme
                  </Text>
                  <M3SegmentedButtons
                    value={defaultTheme}
                    onChange={setDefaultTheme}
                    options={[
                      { value: 'light', label: 'Light Mode' },
                      { value: 'dark', label: 'Dark Mode' },
                    ]}
                  />
                </View>

                <View style={styles.fieldGroup}>
                  <Text
                    style={[
                      styles.groupLabel,
                      { color: palette.onSurface, fontFamily: FONTS.bodyBold },
                    ]}
                  >
                    Showcase Wall Layout
                  </Text>
                  <M3SegmentedButtons
                    value={engagementConfig.wall_layout}
                    onChange={(val) =>
                      setEngagementConfig((prev) => ({ ...prev, wall_layout: val }))
                    }
                    options={[
                      { value: 'grid', label: 'Dynamic Grid' },
                      { value: 'collage', label: 'Organic Collage' },
                    ]}
                  />
                </View>

                <WallStyleSelector engagementConfig={engagementConfig} setEngagementConfig={setEngagementConfig} />
                <M3SwitchRow
                  title="Floating ink signatures"
                  description={isThemedStyle
                    ? `Floating ink is only available in Classic. ${wallStyleLabel} uses its own themed card frame.`
                    : 'Render signatures directly onto the wall canvas without white paper cards.'}
                  disabled={isThemedStyle}
                  value={!isThemedStyle && floatingSignatures}
                  onValueChange={setFloatingSignatures}
                />
                <M3SwitchRow
                  title="Show showcase header"
                  description="Display your event title, logo, and pledge count along the top of the Big Screen."
                  value={showShowcaseHeader}
                  onValueChange={setShowShowcaseHeader}
                />
                <M3SwitchRow
                  title="Show pledge names"
                  description="Display signer names beneath each signature on the Wall."
                  value={showPledgeNames}
                  onValueChange={setShowPledgeNames}
                />
              </CollapsibleSection>

              {/* Collapsible Section: Intake Form Fields */}
              <CollapsibleSection
                icon={<ClipboardList size={17} color={palette.primary} />}
                title="Intake Form Fields"
                description="Optional organization, contact info, and written pledge messages"
                summary={intakeSummary}
                open={openSections.intake}
                onToggle={() => toggleSection('intake')}
              >
                <SessionIntakeSection
                  fields={fieldsConfig}
                  onChange={updateFieldConfig}
                  compact={!customIntakeLabels}
                />
                <M3SwitchRow
                  title="Customize required flags & labels"
                  description="Edit field labels and toggle required validation per intake field."
                  value={customIntakeLabels}
                  onValueChange={setCustomIntakeLabels}
                />
                <Text
                  style={[
                    styles.helperText,
                    { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
                  ]}
                >
                  Email and phone numbers are stored for Admin CSV/Excel exports only and never shown on public Kiosk or Showcase screens.
                </Text>
              </CollapsibleSection>

              {/* Collapsible Section: Engagement & Keepsakes */}
              <CollapsibleSection
                icon={<Award size={17} color={palette.primary} />}
                title="Engagement & Keepsakes"
                description="Digital keepsake cards, goal progress bar, milestones, and message ticker"
                summary={engagementSummary}
                open={openSections.engagement}
                onToggle={() => toggleSection('engagement')}
              >
                <SessionEngagementSection
                  engagementConfig={engagementConfig}
                  setEngagementConfig={setEngagementConfig}
                  showLayout={false}
                />
              </CollapsibleSection>

              {/* Collapsible Section: Live Event Safety & Kiosk Lock */}
              <CollapsibleSection
                icon={<Shield size={17} color={palette.primary} />}
                title="Live Event Safety & Kiosk Lock"
                description="Pre-moderation queue, staff PIN lock, and idle attract screen"
                summary={safetySummary}
                open={openSections.safety}
                onToggle={() => toggleSection('safety')}
              >
                <SessionSafetySection
                  kioskConfig={kioskConfig}
                  setKioskConfig={setKioskConfig}
                  requireModeration={requireModeration}
                  setRequireModeration={setRequireModeration}
                  customAttractText
                />
              </CollapsibleSection>

              {/* Submit Card */}
              <M3Card style={styles.submitCard}>
                <Text
                  style={[
                    styles.helperText,
                    { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
                  ]}
                >
                  Creates a unique Session ID, public Kiosk & Showcase QRs, plus a private Admin QR & Access Card.
                </Text>
                <M3Button
                  title={creating ? 'Creating Session…' : 'Create Pledge Wall'}
                  variant="filled"
                  loading={creating}
                  onPress={() => void handleCreate()}
                  icon={<ArrowRight size={16} color={palette.onPrimary} />}
                />
              </M3Card>
            </>
          )}
        </View>
      </ScrollView>

      <SessionAccessModal
        open={accessModalOpen}
        session={createdResult?.session ?? null}
        adminToken={createdResult?.adminToken ?? ''}
        serverUrl={activeServerUrl}
        onClose={() => setAccessModalOpen(false)}
        onOpenAdmin={(sessionId) =>
          router.replace({
            pathname: '/walls/[sessionId]',
            params: { sessionId, serverUrl: activeServerUrl },
          })
        }
      />
    </KeyboardAvoidingView>
  );
}

function CollapsibleSection({
  icon,
  title,
  description,
  summary,
  open,
  onToggle,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  summary: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  const { palette } = useAppTheme();

  return (
    <M3Card style={styles.card}>
      <Pressable
        onPress={onToggle}
        style={styles.collapseHeader}
        accessibilityRole="button"
        accessibilityLabel={`${open ? 'Collapse' : 'Expand'} ${title}`}
      >
        <View style={[styles.sectionIconBox, { backgroundColor: palette.secondaryContainer }]}>
          {icon}
        </View>
        <View style={styles.collapseTitleWrap}>
          <Text
            style={[
              styles.collapseTitle,
              { color: palette.onSurface, fontFamily: FONTS.brandBold },
            ]}
          >
            {title}
          </Text>
          <Text
            style={[
              styles.collapseDesc,
              { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
            ]}
          >
            {description}
          </Text>
          <View
            style={[
              styles.summaryBadge,
              { backgroundColor: palette.surfaceContainerHigh },
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.summaryText,
                { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyBold },
              ]}
            >
              {summary}
            </Text>
          </View>
        </View>
        {open ? (
          <ChevronUp size={20} color={palette.onSurfaceVariant} />
        ) : (
          <ChevronDown size={20} color={palette.onSurfaceVariant} />
        )}
      </Pressable>

      {open ? <View style={styles.collapseBody}>{children}</View> : null}
    </M3Card>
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
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerTitle: {
    fontSize: 19,
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
    alignItems: 'center',
  },
  container: {
    width: '100%',
    maxWidth: 640,
    gap: 14,
  },
  authGuardCard: {
    gap: 12,
    padding: 20,
  },
  createdBanner: {
    gap: 10,
    padding: 16,
  },
  createdHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  createdTitle: {
    flex: 1,
    fontSize: 15,
  },
  createdActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  card: {
    gap: 12,
    padding: 18,
  },
  eyebrow: {
    fontSize: 11,
    letterSpacing: 0.7,
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  sectionTitle: {
    fontSize: 18,
  },
  helperText: {
    fontSize: 12,
    lineHeight: 18,
  },
  fieldGroup: {
    gap: 8,
  },
  groupLabel: {
    fontSize: 13,
  },
  collapseHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  sectionIconBox: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  collapseTitleWrap: {
    flex: 1,
    gap: 4,
  },
  collapseTitle: {
    fontSize: 16,
  },
  collapseDesc: {
    fontSize: 12,
    lineHeight: 17,
  },
  summaryBadge: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
    marginTop: 2,
  },
  summaryText: {
    fontSize: 11,
  },
  collapseBody: {
    gap: 12,
    paddingTop: 6,
  },
  submitCard: {
    gap: 12,
    padding: 18,
  },
});
