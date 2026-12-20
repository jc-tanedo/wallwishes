'use client';

import { canFloat } from '@/lib/branding';
import { useState, type Dispatch, type SetStateAction } from 'react';
import {
  Button,
  ButtonGroup,
  Card,
  Divider,
  LinearProgressIndicator,
  LoadingIndicator,
  Switch,
  TextField,
  useSnackbar,
} from 'm3-expressive-react';
import { ArrowLeft, ArrowRight, Check, Shield } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useAppTheme } from '@/components/AppThemeProvider';
import { DisclosureSection } from '@/components/DisclosureSection';
import { KioskBrandingFields } from '@/components/BrandingFields';
import { LogoUploader } from '@/components/LogoUploader';
import { SeedColorPicker } from '@/components/SeedColorPicker';
import {
  SessionBrandingFields,
  SessionEngagementFields,
  SessionIntakeFields,
  SessionSafetyFields,
  WallStyleSelector,
} from '@/components/SessionSettingsFields';
import { WallWizardPreview } from '@/components/WallWizardPreview';
import { DEFAULT_PLEDGE_STATEMENT, SESSION_PRESETS } from '@/lib/session-config';
import { DEFAULT_REVIEW_ANIMATION, REVIEW_ANIMATION_OPTIONS, REVIEW_UPGRADE_MESSAGE, supportsReviewWalls, type ReviewAnimation, type SubmissionType } from '@/lib/review';
import {
  DEFAULT_ENGAGEMENT_CONFIG,
  DEFAULT_FIELDS_CONFIG,
  DEFAULT_KIOSK_CONFIG,
  engagementConfigSchema,
  kioskConfigSchema,
  type EngagementConfig,
  type FieldsConfig,
  type KioskConfig,
  type SessionAdmin,
  type ThemeMode,
} from '@/lib/types';
import { withBasePath } from '@/lib/url';
import { getWallStyle } from '@/lib/wall-styles';
import {
  WALL_WIZARD_PRESET_CARDS,
  WALL_WIZARD_STEP_META,
  WALL_WIZARD_STEPS,
  applyWizardPreset,
  buildWizardReviewSummary,
  getNextWizardStep,
  getPreviousWizardStep,
  getWizardStepIndex,
  validateWizardStep,
  switchWizardSubmissionType,
  type WallWizardDraft,
  type WallWizardStepId,
  type WizardPreviewMode,
} from '@/lib/wall-wizard';

export function WallCreationWizard({
  onCreated,
}: {
  onCreated: (created: { session: SessionAdmin; adminToken: string }) => void;
}) {
  const reduceMotion = useReducedMotion();
  const { setMode, seedColor, setSeedColor } = useAppTheme();
  const { show } = useSnackbar();

  const [activeStep, setActiveStep] = useState<WallWizardStepId>(WALL_WIZARD_STEPS[0]);
  const [previewMode, setPreviewMode] = useState<WizardPreviewMode>(WALL_WIZARD_STEP_META[0].defaultPreview);
  const [activePreset, setActivePreset] = useState<keyof typeof SESSION_PRESETS>('standard');
  const [safetyOpen, setSafetyOpen] = useState(false);
  const [creating, setCreating] = useState(false);

  const [submissionType, setSubmissionType] = useState<SubmissionType>('illustration');
  const [reviewAnimation, setReviewAnimation] = useState<ReviewAnimation>(DEFAULT_REVIEW_ANIMATION);
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [pledgeStatement, setPledgeStatement] = useState(DEFAULT_PLEDGE_STATEMENT);
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(null);
  const [defaultTheme, setDefaultTheme] = useState<ThemeMode>('light');
  const [floatingSignatures, setFloatingSignatures] = useState(true);
  const [showShowcaseHeader, setShowShowcaseHeader] = useState(false);
  const [showPledgeNames, setShowPledgeNames] = useState(true);
  const [requireModeration, setRequireModeration] = useState(false);
  const [kioskConfig, setKioskConfig] = useState<KioskConfig>(DEFAULT_KIOSK_CONFIG);
  const [engagementConfig, setEngagementConfig] =
    useState<EngagementConfig>(DEFAULT_ENGAGEMENT_CONFIG);
  const [fieldsConfig, setFieldsConfig] = useState<FieldsConfig>(DEFAULT_FIELDS_CONFIG);

  const draft: WallWizardDraft = {
    submission_type: submissionType,
    review_animation: reviewAnimation,
    title,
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

  const isThemedStyle = Boolean(getWallStyle(engagementConfig.wall_style));
  const stepIndex = getWizardStepIndex(activeStep);
  const stepMeta = WALL_WIZARD_STEP_META[stepIndex];
  const prevStep = getPreviousWizardStep(activeStep);
  const nextStepId = getNextWizardStep(activeStep);
  const nextStepMeta = nextStepId
    ? WALL_WIZARD_STEP_META[getWizardStepIndex(nextStepId)]
    : null;

  const updateFieldConfig = (
    key: keyof FieldsConfig,
    update: Partial<FieldsConfig[keyof FieldsConfig]>
  ) => {
    setFieldsConfig((prev) => ({ ...prev, [key]: { ...prev[key], ...update } }));
  };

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

  const applyPreset = (name: keyof typeof SESSION_PRESETS) => {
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

  const goToStep = (targetStep: WallWizardStepId) => {
    const targetIdx = getWizardStepIndex(targetStep);
    if (targetIdx > stepIndex) {
      const check = validateWizardStep(activeStep, draft);
      if (!check.ok) {
        if (check.targetStep === 'guests') setSafetyOpen(true);
        void show(check.error);
        setActiveStep(check.targetStep);
        setPreviewMode(
          WALL_WIZARD_STEP_META[getWizardStepIndex(check.targetStep)].defaultPreview
        );
        return;
      }
    }
    setActiveStep(targetStep);
    setPreviewMode(WALL_WIZARD_STEP_META[targetIdx].defaultPreview);
  };

  const handleNext = () => {
    if (!nextStepId) return;
    goToStep(nextStepId);
  };

  const handleBack = () => {
    if (!prevStep) return;
    setActiveStep(prevStep);
    setPreviewMode(WALL_WIZARD_STEP_META[getWizardStepIndex(prevStep)].defaultPreview);
  };

  const handleCreateSession = async () => {
    if (creating) return;
    const check = validateWizardStep('review', draft);
    if (!check.ok) {
      setActiveStep(check.targetStep);
      setPreviewMode(WALL_WIZARD_STEP_META[getWizardStepIndex(check.targetStep)].defaultPreview);
      if (check.targetStep === 'guests') setSafetyOpen(true);
      void show(check.error);
      return;
    }

    const parsedKiosk = kioskConfigSchema.safeParse(kioskConfig);
    if (!parsedKiosk.success) {
      setActiveStep('guests');
      setSafetyOpen(true);
      void show(parsedKiosk.error.issues[0]?.message || 'Check kiosk safety settings');
      return;
    }

    const parsedEngagement = engagementConfigSchema.safeParse(engagementConfig);
    if (!parsedEngagement.success) {
      setActiveStep('guests');
      void show(parsedEngagement.error.issues[0]?.message || 'Check engagement settings');
      return;
    }

    setCreating(true);
    try {
      if (submissionType === 'textarea') {
        const health = await fetch(withBasePath('/api/health'), { cache: 'no-store' });
        if (!await supportsReviewWalls(health)) {
          void show(REVIEW_UPGRADE_MESSAGE);
          return;
        }
      }
      const res = await fetch(withBasePath('/api/sessions'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          submission_type: submissionType,
          review_animation: reviewAnimation,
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
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        void show(data.error || 'Failed to create wall');
        return;
      }

      onCreated(data);
      void show(submissionType === 'textarea' ? 'Review wall created and saved' : 'Pledge wall created and saved');
    } catch {
      void show('Network error while creating session');
    } finally {
      setCreating(false);
    }
  };

  const safetySummary =
    [
      requireModeration ? 'Pre-moderation' : null,
      kioskConfig.lock_enabled
        ? kioskConfig.unlock_pin
          ? 'PIN lock'
          : 'Hold lock'
        : null,
      kioskConfig.attract_enabled ? `Attract ${kioskConfig.attract_idle_seconds}s` : null,
    ]
      .filter(Boolean)
      .join(' · ') || 'Open kiosk';

  return (
    <Card
      variant="elevated"
      className="rounded-[28px] p-5 sm:p-8 bg-[var(--md-sys-color-surface-container-low)]"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (activeStep === 'review') {
            void handleCreateSession();
          } else {
            handleNext();
          }
        }}
        className="flex flex-col gap-6"
      >
        {/* Wizard Header & Step Progress */}
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-brand text-2xl font-bold text-[var(--md-sys-color-on-surface)]">
                Create a Pledge or Review Wall
              </h2>
              <p className="mt-0.5 text-sm text-[var(--md-sys-color-on-surface-variant)]">
                Follow each step and watch the live preview update.
              </p>
            </div>
            <span className="rounded-full bg-[var(--md-sys-color-secondary-container)] px-3 py-1 font-brand text-xs font-bold text-[var(--md-sys-color-on-secondary-container)]">
              Step {stepIndex + 1} of {WALL_WIZARD_STEPS.length}
            </span>
          </div>

          <LinearProgressIndicator
            value={(stepIndex + 1) / WALL_WIZARD_STEPS.length}
            thickness={6}
            aria-label={`Wall setup progress: step ${stepIndex + 1} of ${WALL_WIZARD_STEPS.length}`}
          />

          <div
            role="tablist"
            aria-label="Wall creation steps"
            className="flex flex-wrap gap-2 lg:grid lg:grid-cols-5"
          >
            {WALL_WIZARD_STEP_META.map((meta) => {
              const isCurrent = meta.id === activeStep;
              const isCompleted = meta.index < stepIndex;
              return (
                <button
                  key={meta.id}
                  type="button"
                  role="tab"
                  aria-selected={isCurrent}
                  onClick={() => goToStep(meta.id)}
                  className={[
                    'flex items-center gap-2 rounded-2xl border px-3 py-2 text-left transition-colors cursor-pointer',
                    isCurrent
                      ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] shadow-2xs'
                      : isCompleted
                        ? 'border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container)]'
                        : 'border-[var(--md-sys-color-outline-variant)]/70 bg-transparent text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-lowest)]',
                  ].join(' ')}
                >
                  <span
                    className={[
                      'flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold',
                      isCurrent
                        ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]'
                        : isCompleted
                          ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]'
                          : 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)]',
                    ].join(' ')}
                  >
                    {isCompleted ? <Check className="h-3 w-3" /> : meta.index + 1}
                  </span>
                  <span className="truncate font-brand text-xs font-bold">{meta.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Two-Column Wizard Body + Sticky Live Preview */}
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <div className="min-w-0 lg:col-span-7">
            <div className="mb-4">
              <h3 className="font-brand text-lg font-bold text-[var(--md-sys-color-on-surface)]">
                {stepMeta.title}
              </h3>
              <p className="text-xs text-[var(--md-sys-color-on-surface-variant)] sm:text-sm">
                {stepMeta.description}
              </p>
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={activeStep}
                initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
                transition={{ duration: reduceMotion ? 0.12 : 0.2, ease: [0.2, 0, 0, 1] }}
                className="flex flex-col gap-5"
              >
                {activeStep === 'mode' && (
                  <fieldset className="flex min-w-0 flex-col gap-3 rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] p-4">
                    <legend className="px-1 text-xs font-bold uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">Submission Type</legend>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {([
                        ['illustration', 'Illustration', 'Draw a signature that comes to life on your wall.'],
                        ['textarea', 'Textarea', 'Write a review, with an optional star rating and animated wall reveal.'],
                      ] as const).map(([value, label, description]) => (
                        <button key={value} type="button" aria-pressed={submissionType === value} onClick={() => changeSubmissionType(value)} className={`rounded-xl border p-3 text-left transition-colors ${submissionType === value ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-secondary-container)]/50' : 'border-[var(--md-sys-color-outline-variant)]'}`}>
                          <span className="block font-semibold">{label}</span><span className="mt-1 block text-xs text-[var(--md-sys-color-on-surface-variant)]">{description}</span>
                        </button>
                      ))}
                    </div>
                    {submissionType === 'textarea' && <>
                      <label htmlFor="review-animation" className="text-sm font-semibold">Review Reveal Style</label>
                      <select id="review-animation" value={reviewAnimation} onChange={(event) => { setReviewAnimation(event.target.value as ReviewAnimation); setPreviewMode('wall'); }} className="min-w-0 rounded-xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] px-3 py-2 text-sm">
                        {REVIEW_ANIMATION_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                      </select>
                      <p className="text-xs text-[var(--md-sys-color-on-surface-variant)]">{REVIEW_ANIMATION_OPTIONS.find(({ value }) => value === reviewAnimation)?.description} This choice is fixed after creation.</p>
                    </>}
                  </fieldset>
                )}

                {activeStep === 'basics' && (
                  <>
                    <div className="flex flex-col gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
                        Choose a Starting Point
                      </span>
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {WALL_WIZARD_PRESET_CARDS.map((card) => {
                          const selected = activePreset === card.id;
                          return (
                            <button
                              key={card.id}
                              type="button"
                              aria-pressed={selected}
                              onClick={() => applyPreset(card.id)}
                              className={[
                                'flex flex-col gap-1 rounded-2xl border p-3.5 text-left transition-all cursor-pointer',
                                selected
                                  ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-secondary-container)]/40 ring-1 ring-[var(--md-sys-color-primary)]'
                                  : 'border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] hover:bg-[var(--md-sys-color-surface-container)]',
                              ].join(' ')}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-brand text-sm font-bold text-[var(--md-sys-color-on-surface)]">
                                  {card.label}
                                </span>
                                {selected && (
                                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]">
                                    <Check className="h-3 w-3" />
                                  </span>
                                )}
                              </div>
                              <p className="text-xs leading-snug text-[var(--md-sys-color-on-surface-variant)]">
                                {card.description}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex flex-col gap-3 rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] p-4">
                      <span className="text-xs font-bold uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
                        Event Name &amp; Prompt (Optional)
                      </span>
                      <SessionBrandingFields
                        title={title}
                        subtitle={subtitle}
                        statement={pledgeStatement}
                        setDraftTitle={setTitle}
                        setDraftSubtitle={setSubtitle}
                        setDraftStatement={setPledgeStatement}
                        submissionType={submissionType}
                        optional
                      />
                    </div>

                    <div className="rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] p-4">
                      <LogoUploader value={logoDataUrl} onChange={setLogoDataUrl} />
                    </div>
                  </>
                )}

                {activeStep === 'style' && (
                  <>
                    <div className="flex flex-col gap-3 rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] p-4">
                      <div>
                        <span className="text-xs font-bold uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
                          Showcase Wall Style
                        </span>
                        <p className="mt-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                          Browse visual surfaces and animated card styles for your big screen and posters.
                        </p>
                      </div>
                      <WallStyleSelector
                        engagementConfig={engagementConfig}
                        setEngagementConfig={setEngagementConfig}
                      />
                    </div>

                    <div className="flex flex-col gap-4 rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] p-4">
                      <SeedColorPicker value={seedColor} onChange={setSeedColor} />

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="flex flex-col gap-1.5">
                          <span className="text-xs font-bold uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
                            Display Theme
                          </span>
                          <ButtonGroup
                            variant="connected"
                            size="sm"
                            selectionMode="single"
                            selectionRequired
                            value={defaultTheme}
                            onChange={(_ev, val) => {
                              if (val === 'light' || val === 'dark') {
                                setDefaultTheme(val);
                                setMode(val, true);
                              }
                            }}
                            aria-label="Default screen theme"
                          >
                            <Button type="button" value="light" variant="outlined" size="sm">
                              Light
                            </Button>
                            <Button type="button" value="dark" variant="outlined" size="sm">
                              Dark
                            </Button>
                          </ButtonGroup>
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <span className="text-xs font-bold uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
                            Card Arrangement
                          </span>
                          <ButtonGroup
                            variant="connected"
                            size="sm"
                            selectionMode="single"
                            selectionRequired
                            value={engagementConfig.wall_layout}
                            onChange={(_ev, val) => {
                              if (val === 'grid' || val === 'collage') {
                                setEngagementConfig((prev) => ({ ...prev, wall_layout: val }));
                              }
                            }}
                            aria-label="Showcase layout"
                          >
                            <Button type="button" value="grid" variant="outlined" size="sm">
                              Dynamic Grid
                            </Button>
                            <Button type="button" value="collage" variant="outlined" size="sm">
                              Organic Collage
                            </Button>
                          </ButtonGroup>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <label className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] px-3.5 py-3 text-xs font-semibold">
                        <span>Event banner at top</span>
                        <Switch
                          selected={showShowcaseHeader}
                          onChange={(_ev, value) => setShowShowcaseHeader(value)}
                        />
                      </label>
                      <label className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] px-3.5 py-3 text-xs font-semibold">
                        <span>{submissionType === 'textarea' ? 'Show reviewer names' : 'Show signer names'}</span>
                        <Switch
                          selected={showPledgeNames}
                          onChange={(_ev, value) => setShowPledgeNames(value)}
                        />
                      </label>
                      <label className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] px-3.5 py-3 text-xs font-semibold">
                        <span>{submissionType === 'textarea' ? 'Floating reviews' : 'Floating ink'}{isThemedStyle ? ' (Classic)' : ''}</span>
                        <Switch
                          disabled={!canFloat(engagementConfig)}
                          selected={canFloat(engagementConfig) && floatingSignatures}
                          onChange={(_ev, value) => setFloatingSignatures(value)}
                        />
                      </label>
                    </div>
                  </>
                )}

                {activeStep === 'guests' && (
                  <>
                    <div className="flex flex-col gap-3 rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] p-4">
                      <div>
                        <div className="text-sm font-semibold">What Guests Fill Out</div>
                        <p className="mt-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                          {submissionType === 'textarea' ? 'Written reviews are always included.' : 'Signatures are always included.'} Tap any field to show or hide it on the kiosk.
                        </p>
                      </div>
                      <SessionIntakeFields
                        fields={fieldsConfig}
                        onChange={updateFieldConfig}
                        compact
                        submissionType={submissionType}
                      />
                      {fieldsConfig.message.enabled && (
                        <TextField
                          variant="outlined"
                          style={{ minWidth: 0 }}
                          label={submissionType === 'textarea' ? 'Extra Review Note Label' : 'Message Field Label'}
                          value={fieldsConfig.message.label}
                          onChange={(event) => updateFieldConfig('message', { label: event.target.value })}
                        />
                      )}
                      <p className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                        Email and phone numbers are saved for organizer exports only and never displayed on the big screen.
                      </p>
                    </div>

                    <KioskBrandingFields config={kioskConfig} setConfig={setKioskConfig} />
                    <SessionEngagementFields
                      engagementConfig={engagementConfig}
                      setEngagementConfig={setEngagementConfig}
                      showLayout={false}
                      submissionType={submissionType}
                    />

                    <DisclosureSection
                      icon={<Shield className="h-4 w-4" />}
                      title="Moderation & Kiosk Safety (Optional)"
                      description="Approval queue, staff PIN lock, and idle invite screen"
                      summaryBadge={safetySummary}
                      open={safetyOpen}
                      onToggle={() => setSafetyOpen((v) => !v)}
                    >
                      <SessionSafetyFields
                        kioskConfig={kioskConfig}
                        setKioskConfig={handleKioskConfigChange}
                        requireModeration={requireModeration}
                        setRequireModeration={setRequireModeration}
                        customAttractText
                      />
                    </DisclosureSection>
                  </>
                )}

                {activeStep === 'review' && (
                  <div className="flex flex-col gap-4">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {buildWizardReviewSummary(draft).map((section) => (
                        <div
                          key={section.heading}
                          className="flex flex-col justify-between gap-2.5 rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] p-4"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <h4 className="font-brand text-sm font-bold text-[var(--md-sys-color-on-surface)]">
                                {section.heading}
                              </h4>
                              <Button
                                type="button"
                                variant="text"
                                size="xs"
                                onClick={() => goToStep(section.step)}
                              >
                                Edit
                              </Button>
                            </div>
                            <ul className="mt-2 space-y-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                              {section.items.map((item) => (
                                <li key={item}>{item}</li>
                              ))}
                            </ul>
                          </div>
                        </div>
                      ))}
                    </div>
                    <p className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                      After launch, you can moderate submissions and adjust the wall’s appearance in Admin.
                    </p>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="lg:col-span-5 lg:sticky lg:top-6">
            <WallWizardPreview
              draft={draft}
              previewMode={previewMode}
              onPreviewModeChange={setPreviewMode}
            />
          </div>
        </div>

        <Divider />

        {/* Wizard Footer Navigation */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {prevStep && (
              <Button
                type="button"
                variant="outlined"
                size="md"
                onClick={handleBack}
                startIcon={<ArrowLeft className="h-4 w-4" />}
              >
                Back
              </Button>
            )}
            {activeStep !== 'review' && (
              <Button
                type="button"
                variant="text"
                size="sm"
                disabled={creating}
                onClick={() => void handleCreateSession()}
              >
                Quick Launch
              </Button>
            )}
          </div>

          <div className="ml-auto flex items-center gap-2">
            {nextStepMeta ? (
              <Button
                type="button"
                variant="filled"
                size="md"
                onClick={handleNext}
                endIcon={<ArrowRight className="h-4 w-4" />}
              >
                Next: {nextStepMeta.shortLabel}
              </Button>
            ) : (
              <Button
                type="submit"
                variant="filled"
                size="md"
                disabled={creating}
                endIcon={
                  creating ? (
                    <LoadingIndicator size={18} color="currentColor" />
                  ) : (
                    <ArrowRight className="h-4 w-4" />
                  )
                }
              >
                {creating ? 'Creating Session…' : submissionType === 'textarea' ? 'Create Review Wall' : 'Create Pledge Wall'}
              </Button>
            )}
          </div>
        </div>
      </form>
    </Card>
  );
}
