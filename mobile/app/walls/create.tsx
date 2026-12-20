import { canFloat } from '@wallwishes/branding';
import React, { useState, type Dispatch, type SetStateAction } from 'react';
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
  Check,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  KeyRound,
  Moon,
  QrCode,
  Shield,
  Smartphone,
  Sun,
} from 'lucide-react-native';
import { DEFAULT_PLEDGE_STATEMENT, SESSION_PRESETS } from '@wallwishes/session-config';
import {
  DEFAULT_REVIEW_ANIMATION,
  REVIEW_ANIMATION_OPTIONS,
  resolveSubmissionDefaults,
  type ReviewAnimation,
  type SubmissionType,
} from '@wallwishes/review';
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
import {
  WALL_WIZARD_PRESET_CARDS,
  WALL_WIZARD_STEPS,
  WALL_WIZARD_STEP_META,
  applyWizardPreset,
  buildWizardReviewSummary,
  getNextWizardStep,
  getPreviousWizardStep,
  getWizardStepIndex,
  switchWizardSubmissionType,
  validateWizardStep,
  type WallWizardDraft,
  type WallWizardStepId,
  type WizardPreviewMode,
} from '@wallwishes/wall-wizard';
import { useAppState } from '@/context/AppStateContext';
import { useSnackbar } from '@/context/SnackbarContext';
import { FONTS, useAppTheme } from '@/context/ThemeContext';
import { ImageUploadCard } from '@/components/ui/ImageUploadCard';
import { M3Button } from '@/components/ui/M3Button';
import { KioskBrandingFields } from '@/components/ui/BrandingFields';
import { M3Card } from '@/components/ui/M3Card';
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
import { WallWizardPreview } from '@/components/ui/WallWizardPreview';
import { DEFAULT_M3_SEED_COLOR } from '@/lib/m3-theme';

type PresetKey = keyof typeof SESSION_PRESETS;

export default function CreateWallScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { palette, preference, cyclePreference, setSeedColor: setAppSeedColor } = useAppTheme();
  const { show } = useSnackbar();
  const { ready, activeServerUrl, bearerToken, getApiClient, rememberWall } = useAppState();

  const [activeStep, setActiveStep] = useState<WallWizardStepId>(WALL_WIZARD_STEPS[0]);
  const [previewMode, setPreviewMode] = useState<WizardPreviewMode>(WALL_WIZARD_STEP_META[0].defaultPreview);
  const [activePreset, setActivePreset] = useState<PresetKey>('standard');
  const [submissionType, setSubmissionType] = useState<SubmissionType>('illustration');
  const [reviewAnimation, setReviewAnimation] = useState<ReviewAnimation>(DEFAULT_REVIEW_ANIMATION);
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
  const [safetyOpen, setSafetyOpen] = useState(false);

  const [creating, setCreating] = useState(false);
  const [accessModalOpen, setAccessModalOpen] = useState(false);
  const [createdResult, setCreatedResult] = useState<{
    session: SessionAdmin;
    adminToken: string;
  } | null>(null);

  const ThemeIcon =
    preference === 'light' ? Sun : preference === 'dark' ? Moon : Smartphone;

  const submissionDefaults = resolveSubmissionDefaults(submissionType);
  const draft: WallWizardDraft = {
    submission_type: submissionType,
    review_animation: reviewAnimation,
    title: title.trim() || submissionDefaults.title,
    subtitle,
    pledge_statement: pledgeStatement,
    logo_data_url: logoDataUrl,
    seed_color: seedColor,
    default_theme: defaultTheme,
    floating_signatures: floatingSignatures,
    show_showcase_header: showShowcaseHeader,
    show_pledge_names: showPledgeNames,
    require_moderation: requireModeration,
    kiosk_config: kioskConfig,
    engagement_config: engagementConfig,
    fields_config: fieldsConfig,
  };

  const changeSubmissionType = (nextType: SubmissionType) => {
    const next = switchWizardSubmissionType(draft, nextType);
    setSubmissionType(next.submission_type);
    setTitle(next.title);
    setPledgeStatement(next.pledge_statement);
    setKioskConfig(next.kiosk_config);
    setEngagementConfig(next.engagement_config);
  };

  const stepIndex = getWizardStepIndex(activeStep);
  const stepMeta = WALL_WIZARD_STEP_META[stepIndex];
  const prevStep = getPreviousWizardStep(activeStep);
  const nextStepId = getNextWizardStep(activeStep);
  const nextStepMeta = nextStepId
    ? WALL_WIZARD_STEP_META[getWizardStepIndex(nextStepId)]
    : null;

  const handleKioskConfigChange: Dispatch<SetStateAction<KioskConfig>> = (action) => {
    const next = typeof action === 'function' ? action(kioskConfig) : action;
    setKioskConfig(next);
    if (!kioskConfig.attract_enabled && next.attract_enabled) {
      setPreviewMode('attract');
    } else if (
      kioskConfig.attract_enabled &&
      !next.attract_enabled &&
      previewMode === 'attract'
    ) {
      setPreviewMode('kiosk');
    }
  };

  const applyPreset = (name: PresetKey) => {
    const preset = applyWizardPreset(draft, name);
    setActivePreset(name);
    setFloatingSignatures(preset.floating_signatures);
    setShowShowcaseHeader(preset.show_showcase_header);
    setShowPledgeNames(preset.show_pledge_names);
    setRequireModeration(preset.require_moderation);
    setKioskConfig(preset.kiosk_config);
    setEngagementConfig(preset.engagement_config);
    if (!preset.kiosk_config.attract_enabled && previewMode === 'attract') {
      setPreviewMode('wall');
    }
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

  const goToStep = (targetStep: WallWizardStepId) => {
    const targetIdx = getWizardStepIndex(targetStep);
    if (targetIdx > stepIndex) {
      const check = validateWizardStep(activeStep, draft);
      if (!check.ok) {
        if (check.targetStep === 'guests') {
          setSafetyOpen(true);
          if (check.error.includes('intake field')) setCustomIntakeLabels(true);
        }
        show(check.error);
        setActiveStep(check.targetStep);
        setPreviewMode(WALL_WIZARD_STEP_META[getWizardStepIndex(check.targetStep)].defaultPreview);
        return;
      }
    }
    setActiveStep(targetStep);
    setPreviewMode(WALL_WIZARD_STEP_META[targetIdx].defaultPreview);
  };

  const handleCreate = async () => {
    if (creating) return;

    const check = validateWizardStep('review', draft);
    if (!check.ok) {
      setActiveStep(check.targetStep);
      setPreviewMode(WALL_WIZARD_STEP_META[getWizardStepIndex(check.targetStep)].defaultPreview);
      if (check.targetStep === 'guests') {
        setSafetyOpen(true);
        if (check.error.includes('intake field')) setCustomIntakeLabels(true);
      }
      show(check.error);
      return;
    }

    const parsedKiosk = kioskConfigSchema.safeParse(kioskConfig);
    if (!parsedKiosk.success) {
      setActiveStep('guests');
      setSafetyOpen(true);
      show(parsedKiosk.error.issues[0]?.message || 'Check kiosk safety settings');
      return;
    }

    const parsedEngagement = engagementConfigSchema.safeParse(engagementConfig);
    if (!parsedEngagement.success) {
      setActiveStep('guests');
      show(parsedEngagement.error.issues[0]?.message || 'Check engagement settings');
      return;
    }

    setCreating(true);
    try {
      const api = await getApiClient(activeServerUrl);
      const created = await api.createSession({
        title: title.trim() || submissionDefaults.title,
        subtitle: subtitle.trim(),
        submission_type: submissionType,
        review_animation: reviewAnimation,
        pledge_statement: pledgeStatement.trim() || submissionDefaults.prompt,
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
      show(`${submissionType === 'textarea' ? 'Review wall' : 'Pledge wall'} created and saved`);
    } catch (error) {
      show(error instanceof Error ? error.message : 'Failed to create wall');
    } finally {
      setCreating(false);
    }
  };

  const currentWallStyle = engagementConfig.wall_style ?? 'classic';
  const isThemedStyle = currentWallStyle !== 'classic';
  const wallStyleLabel =
    WALL_STYLE_OPTIONS.find((opt) => opt.value === currentWallStyle)?.label ?? 'Classic';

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
            {submissionType === 'textarea' ? 'Create Review Wall' : 'Create Pledge Wall'}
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
                Sign in with an Organizer or Super-Admin dashboard password on this server to create new walls.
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

              {/* Wizard Progress & Stepper */}
              <M3Card style={styles.card}>
                <View style={styles.stepTopRow}>
                  <Text
                    style={[
                      { flexShrink: 1 },
                      styles.sectionTitle,
                      { color: palette.onSurface, fontFamily: FONTS.brandBold },
                    ]}
                  >
                    {stepMeta.title}
                  </Text>
                  <View style={[styles.stepBadge, { backgroundColor: palette.secondaryContainer }]}>
                    <Text
                      style={[
                        styles.stepBadgeText,
                        { color: palette.onSecondaryContainer, fontFamily: FONTS.bodyBold },
                      ]}
                    >
                      Step {stepIndex + 1} of {WALL_WIZARD_STEPS.length}
                    </Text>
                  </View>
                </View>

                <View style={[styles.progressTrack, { backgroundColor: palette.surfaceContainerHighest }]}>
                  <View
                    style={[
                      styles.progressFill,
                      {
                        backgroundColor: palette.primary,
                        width: `${((stepIndex + 1) / WALL_WIZARD_STEPS.length) * 100}%`,
                      },
                    ]}
                  />
                </View>

                <View style={styles.stepTabsRow}>
                  {WALL_WIZARD_STEP_META.map((meta) => {
                    const isCurrent = meta.id === activeStep;
                    const isCompleted = meta.index < stepIndex;
                    return (
                      <Pressable
                        key={meta.id}
                        onPress={() => goToStep(meta.id)}
                        style={[
                          styles.stepPill,
                          {
                            borderColor: isCurrent ? palette.primary : palette.outlineVariant,
                            backgroundColor: isCurrent
                              ? palette.primaryContainer
                              : palette.surfaceContainerLowest,
                          },
                        ]}
                      >
                        <View
                          style={[
                            styles.stepPillNum,
                            {
                              backgroundColor: isCurrent
                                ? palette.primary
                                : isCompleted
                                  ? palette.secondaryContainer
                                  : palette.surfaceContainerHigh,
                            },
                          ]}
                        >
                          {isCompleted ? (
                            <Check size={10} color={palette.onSecondaryContainer} />
                          ) : (
                            <Text
                              style={[
                                styles.stepPillNumText,
                                {
                                  color: isCurrent ? palette.onPrimary : palette.onSurfaceVariant,
                                  fontFamily: FONTS.bodyBold,
                                },
                              ]}
                            >
                              {meta.index + 1}
                            </Text>
                          )}
                        </View>
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.stepPillLabel,
                            {
                              color: isCurrent ? palette.onPrimaryContainer : palette.onSurface,
                              fontFamily: isCurrent ? FONTS.bodyBold : FONTS.bodyMedium,
                            },
                          ]}
                        >
                          {meta.shortLabel}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text
                  style={[
                    styles.helperText,
                    { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
                  ]}
                >
                  {stepMeta.description}
                </Text>
              </M3Card>

              {activeStep === 'mode' && (
                <M3Card style={styles.card}>
                  <Text
                    style={[
                      styles.sectionTitle,
                      { color: palette.onSurface, fontFamily: FONTS.brandBold },
                    ]}
                  >
                    Submission Type
                  </Text>
                  <Text
                    style={[
                      styles.helperText,
                      { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
                    ]}
                  >
                    Draw a signature or write a review with an optional star rating.
                  </Text>
                  <View accessibilityRole="radiogroup" accessibilityLabel="Guest contribution type">
                    <M3SegmentedButtons
                      value={submissionType}
                      onChange={changeSubmissionType}
                      options={[
                        { value: 'illustration', label: 'Illustration' },
                        { value: 'textarea', label: 'Textarea' }
                      ]}
                    />
                  </View>
                  {submissionType === 'textarea' && <>
                  <Text
                    style={[
                      styles.groupLabel,
                      { color: palette.onSurface, fontFamily: FONTS.bodyBold },
                    ]}
                  >
                    Review reveal style
                  </Text>
                  <View style={styles.revealOptions}>
                    {REVIEW_ANIMATION_OPTIONS.map((option) => {
                      const selected = reviewAnimation === option.value;
                      return (
                        <Pressable
                          key={option.value}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: selected }}
                          accessibilityLabel={`${option.label}. ${option.description}`}
                          onPress={() => {
                            setReviewAnimation(option.value);
                            setPreviewMode('wall');
                          }}
                          style={[
                            styles.revealOption,
                            {
                              borderColor: selected ? palette.primary : palette.outlineVariant,
                              backgroundColor: selected
                                ? palette.secondaryContainer
                                : palette.surfaceContainerLowest,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.revealTitle,
                              {
                                color: selected ? palette.onSecondaryContainer : palette.onSurface,
                                fontFamily: FONTS.bodyBold,
                              },
                            ]}
                          >
                            {option.label}
                          </Text>
                          <Text
                            style={[
                              styles.revealDescription,
                              { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
                            ]}
                          >
                            {option.description}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  </>}
                </M3Card>
              )}

              {/* Persistent Live Preview */}
              <WallWizardPreview
                draft={draft}
                previewMode={previewMode}
                onPreviewModeChange={setPreviewMode}
              />

              {/* Step 2: Event Basics */}
              {activeStep === 'basics' && (
                <>
                  <M3Card style={styles.card}>
                    <Text
                      style={[
                        styles.eyebrow,
                        { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyBold },
                      ]}
                    >
                      CHOOSE A STARTING POINT
                    </Text>
                    <View style={styles.presetGrid}>
                      {WALL_WIZARD_PRESET_CARDS.map((card) => {
                        const selected = activePreset === card.id;
                        return (
                          <Pressable
                            key={card.id}
                            onPress={() => applyPreset(card.id)}
                            style={[
                              styles.presetCard,
                              {
                                borderColor: selected ? palette.primary : palette.outlineVariant,
                                backgroundColor: selected
                                  ? palette.secondaryContainer
                                  : palette.surfaceContainerLowest,
                              },
                            ]}
                          >
                            <View style={styles.presetCardHeader}>
                              <Text
                                style={[
                                  styles.presetCardTitle,
                                  {
                                    color: selected
                                      ? palette.onSecondaryContainer
                                      : palette.onSurface,
                                    fontFamily: FONTS.brandBold,
                                  },
                                ]}
                              >
                                {card.label}
                              </Text>
                              {selected && (
                                <View style={[styles.presetCheck, { backgroundColor: palette.primary }]}>
                                  <Check size={10} color={palette.onPrimary} />
                                </View>
                              )}
                            </View>
                            <Text
                              style={[
                                styles.presetCardDesc,
                                {
                                  color: selected
                                    ? palette.onSecondaryContainer
                                    : palette.onSurfaceVariant,
                                  fontFamily: FONTS.bodyRegular,
                                },
                              ]}
                            >
                              {card.description}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </M3Card>

                  <M3Card variant="elevated" style={styles.card}>
                    <Text
                      style={[
                        styles.sectionTitle,
                        { color: palette.onSurface, fontFamily: FONTS.brandBold },
                      ]}
                    >
                      {submissionType === 'textarea' ? 'Review Wall & Prompt (Optional)' : 'Event Name & Prompt (Optional)'}
                    </Text>
                    <M3TextField
                      label="Event Title (Optional)"
                      placeholder={submissionDefaults.title}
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
                      label={submissionType === 'textarea' ? 'Review Prompt (Optional)' : 'Pledge Statement (Optional)'}
                      placeholder={submissionDefaults.prompt}
                      multiline
                      numberOfLines={2}
                      maxLength={320}
                      value={pledgeStatement}
                      onChangeText={setPledgeStatement}
                    />
                    <ImageUploadCard kind="logo" value={logoDataUrl} onChange={setLogoDataUrl} />
                  </M3Card>
                </>
              )}

              {/* Step 3: Look & Style */}
              {activeStep === 'style' && (
                <M3Card variant="elevated" style={styles.card}>
                  <WallStyleSelector
                    engagementConfig={engagementConfig}
                    setEngagementConfig={setEngagementConfig}
                  />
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
                      Card Arrangement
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

                  <M3SwitchRow
                    title="Event banner at top"
                    description="Display your event title, logo, and pledge count across the top of the big screen."
                    value={showShowcaseHeader}
                    onValueChange={setShowShowcaseHeader}
                  />
                  <M3SwitchRow
                    title={submissionType === 'textarea' ? 'Show reviewer names' : 'Show signer names'}
                    description={submissionType === 'textarea'
                      ? 'Display guest names beneath each review on the wall.'
                      : 'Display guest names beneath each signature on the wall.'}
                    value={showPledgeNames}
                    onValueChange={setShowPledgeNames}
                  />
                  <M3SwitchRow
                    title={submissionType === 'textarea' ? 'Floating reviews' : 'Floating ink signatures'}
                    description={
                      isThemedStyle
                        ? `This setting is only available in Classic. ${wallStyleLabel} uses its own themed card frame.`
                        : engagementConfig.card_color ? 'Reset the card color to enable floating entries.'
                        : submissionType === 'textarea' ? 'Show reviews directly on the wall without paper cards.'
                        : 'Render signatures directly onto the wall canvas without white paper cards.'
                    }
                    disabled={!canFloat(engagementConfig)}
                    value={canFloat(engagementConfig) && floatingSignatures}
                    onValueChange={setFloatingSignatures}
                  />
                </M3Card>
              )}

              {/* Step 4: Guests & Safety */}
              {activeStep === 'guests' && (
                <>
                  <M3Card style={styles.card}>
                    <KioskBrandingFields config={kioskConfig} setConfig={setKioskConfig} />
                  </M3Card>
                  <M3Card style={styles.card}>
                    <Text
                      style={[
                        styles.sectionTitle,
                        { color: palette.onSurface, fontFamily: FONTS.brandBold },
                      ]}
                    >
                      What Guests Fill Out
                    </Text>
                    <Text
                      style={[
                        styles.helperText,
                        { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
                      ]}
                    >
                      {submissionType === 'textarea'
                        ? 'Review text is always included. Tap any field to show or hide it on the kiosk.'
                        : 'Signature is always included. Tap any field to show or hide it on the kiosk.'}
                    </Text>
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
                      Email and phone numbers are stored for Admin exports only and never shown on public Kiosk or Showcase screens.
                    </Text>
                  </M3Card>

                  <M3Card style={styles.card}>
                    <Text
                      style={[
                        styles.sectionTitle,
                        { color: palette.onSurface, fontFamily: FONTS.brandBold },
                      ]}
                    >
                      Engagement & Keepsakes
                    </Text>
                    <SessionEngagementSection
                      engagementConfig={engagementConfig}
                      setEngagementConfig={setEngagementConfig}
                      showLayout={false}
                    />
                  </M3Card>

                  <CollapsibleSection
                    icon={<Shield size={17} color={palette.primary} />}
                    title="Moderation & Kiosk Safety (Optional)"
                    description="Pre-moderation queue, staff PIN lock, and idle attract screen"
                    summary={safetySummary}
                    open={safetyOpen}
                    onToggle={() => setSafetyOpen((v) => !v)}
                  >
                    <SessionSafetySection
                      kioskConfig={kioskConfig}
                      setKioskConfig={handleKioskConfigChange}
                      requireModeration={requireModeration}
                      setRequireModeration={setRequireModeration}
                      customAttractText
                    />
                  </CollapsibleSection>
                </>
              )}

              {/* Step 5: Review & Launch */}
              {activeStep === 'review' && (
                <M3Card style={styles.card}>
                  {buildWizardReviewSummary(draft).map((section) => (
                    <View
                      key={section.heading}
                      style={[
                        styles.reviewBlock,
                        {
                          borderColor: palette.outlineVariant,
                          backgroundColor: palette.surfaceContainerLowest,
                        },
                      ]}
                    >
                      <View style={styles.reviewHeader}>
                        <Text
                          style={[
                            styles.reviewHeading,
                            { color: palette.onSurface, fontFamily: FONTS.brandBold },
                          ]}
                        >
                          {section.heading}
                        </Text>
                        <M3Button
                          title="Edit"
                          variant="text"
                          size="xs"
                          onPress={() => goToStep(section.step)}
                        />
                      </View>
                      {section.items.map((item) => (
                        <Text
                          key={item}
                          style={[
                            styles.reviewItem,
                            { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
                          ]}
                        >
                          • {item}
                        </Text>
                      ))}
                    </View>
                  ))}
                  <Text
                    style={[
                      styles.helperText,
                      { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
                    ]}
                  >
                    Generates your Session ID, public Kiosk & Showcase QRs, plus a private Admin QR & Access Card. Everything can still be tuned live in Admin later.
                  </Text>
                </M3Card>
              )}

              {/* Wizard Footer Actions */}
              <M3Card style={styles.submitCard}>
                <View style={styles.footerActions}>
                  {prevStep ? (
                    <M3Button
                      title="Back"
                      variant="outlined"
                      onPress={() => goToStep(prevStep)}
                      icon={<ArrowLeft size={16} color={palette.primary} />}
                    />
                  ) : null}
                  {activeStep !== 'review' ? (
                    <M3Button
                      title="Quick Launch"
                      variant="text"
                      disabled={creating}
                      onPress={() => void handleCreate()}
                    />
                  ) : null}
                  <View style={styles.footerPrimary}>
                    {nextStepMeta ? (
                      <M3Button
                        title={`Next: ${nextStepMeta.shortLabel}`}
                        variant="filled"
                        onPress={() => goToStep(nextStepMeta.id)}
                        icon={<ArrowRight size={16} color={palette.onPrimary} />}
                      />
                    ) : (
                      <M3Button
                        title={creating ? 'Creating Session…' : submissionType === 'textarea' ? 'Create Review Wall' : 'Create Pledge Wall'}
                        variant="filled"
                        loading={creating}
                        onPress={() => void handleCreate()}
                        icon={<ArrowRight size={16} color={palette.onPrimary} />}
                      />
                    )}
                  </View>
                </View>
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
  revealOptions: {
    gap: 8,
  },
  revealOption: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 4,
  },
  revealTitle: {
    fontSize: 13,
  },
  revealDescription: {
    fontSize: 11,
    lineHeight: 16,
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
  stepTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  stepBadge: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  stepBadgeText: {
    fontSize: 11,
  },
  progressTrack: {
    height: 6,
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  stepTabsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  stepPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  stepPillNum: {
    width: 18,
    height: 18,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepPillNumText: {
    fontSize: 10,
  },
  stepPillLabel: {
    fontSize: 12,
  },
  presetGrid: {
    gap: 8,
  },
  presetCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 4,
  },
  presetCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  presetCardTitle: {
    fontSize: 14,
  },
  presetCheck: {
    width: 18,
    height: 18,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetCardDesc: {
    fontSize: 12,
    lineHeight: 16,
  },
  reviewBlock: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 4,
  },
  reviewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  reviewHeading: {
    fontSize: 14,
  },
  reviewItem: {
    fontSize: 12,
    lineHeight: 17,
  },
  footerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  footerPrimary: {
    marginLeft: 'auto',
  },
});
