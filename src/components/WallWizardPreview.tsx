'use client';

import { useMemo, useState } from 'react';
import { Button, ButtonGroup, generateColorScheme } from 'm3-expressive-react';
import { Clock, Lock, Monitor, PenLine, RotateCcw, ShieldCheck, Smartphone, Sparkles } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { canFloat, classicSurface, kioskColors, kioskPresentation, wallInk } from '@/lib/branding';
import { DEFAULT_KIOSK_CONFIG, DEFAULT_PLEDGE_STATEMENT } from '@/lib/session-config';
import { DEFAULT_REVIEW_ANIMATION, DEFAULT_REVIEW_PROMPT, DEFAULT_REVIEW_TITLE, MAX_REVIEW_LENGTH, REVIEW_ANIMATION_OPTIONS, resolveSubmissionDefaults } from '@/lib/review';
import { ReviewCard, ReviewReveal } from '@/components/ReviewReveal';
import { FIELDS_CONFIG_KEYS, getWallStyleOption } from '@/lib/types';
import { getWallStyle, getWallStyleAnimation, getWallStyleCardPresentation } from '@/lib/wall-styles';
import {
  resolveEffectivePreviewMode,
  type WallWizardDraft,
  type WizardPreviewMode,
} from '@/lib/wall-wizard';

const SAMPLE_PLEDGES = [
  {
    id: 'preview-1',
    name: 'Elena R.',
    org: 'Northstar Lab',
    review: 'A warm welcome, kind people, and the best coffee in town. We will be back!',
    path: 'M 6 16 Q 16 4 28 14 T 54 10',
    tilt: -4.2,
  },
  {
    id: 'preview-2',
    name: 'Marcus V.',
    org: 'Civic Guild',
    review: 'Everything was thoughtfully considered. The whole afternoon felt effortless.',
    path: 'M 8 15 C 16 5 24 20 34 10 T 54 13',
    tilt: 3.1,
  },
  {
    id: 'preview-3',
    name: 'Haruka S.',
    org: 'Heritage Trust',
    review: 'Beautifully made, and even better than we hoped.',
    path: 'M 6 13 C 14 20 22 4 32 14 C 40 20 48 6 55 12',
    tilt: 2.3,
  },
  {
    id: 'preview-4',
    name: 'Devon M.',
    org: 'OpenGrid',
    review: 'An unforgettable experience. Every detail was wonderful.',
    path: 'M 7 17 Q 20 5 30 15 T 53 9',
    tilt: -3.2,
    isNewest: true,
  },
];

export function WallWizardPreview({
  draft,
  previewMode,
  onPreviewModeChange,
}: {
  draft: WallWizardDraft;
  previewMode: WizardPreviewMode;
  onPreviewModeChange: (mode: WizardPreviewMode) => void;
}) {
  const reduceMotion = useReducedMotion();
  const [replayKey, setReplayKey] = useState(0);

  const baseScheme = useMemo(
    () =>
      generateColorScheme({
        seedColor: draft.seed_color,
        mode: draft.default_theme,
        variant: 'expressive',
      }),
    [draft.seed_color, draft.default_theme]
  );

  const wallStyle = draft.engagement_config.wall_style ?? 'classic';
  const styleOption = getWallStyleOption(wallStyle);
  const colors = draft.engagement_config;
  const floating = draft.floating_signatures && canFloat(colors);
  const ink = wallInk(colors, floating);
  const surface = classicSurface(colors, floating);
  const styleSpec = getWallStyle(wallStyle, colors);
  const kiosk = draft.kiosk_config;
  const { rating, panel } = kioskPresentation(kiosk);
  const logo = kiosk.logo_data_url || draft.logo_data_url;
  const kioskBackground = kiosk.background_data_url ? `url("${kiosk.background_data_url}") center / cover` : undefined;
  const styleAnim = getWallStyleAnimation(wallStyle, Boolean(reduceMotion));
  const isThemed = Boolean(styleSpec);
  const isReview = draft.submission_type === 'textarea';
  const hangingTag = wallStyle === 'pegboard' || wallStyle === 'plaques';
  const isCollage = draft.engagement_config.wall_layout === 'collage';
  const spotlightPresentation = styleSpec
    ? getWallStyleCardPresentation(styleSpec, 'preview-spotlight', true)
    : null;
  const displayTitle = draft.title.trim() || (draft.submission_type === 'textarea' ? DEFAULT_REVIEW_TITLE : 'Community Pledge Wall');
  const displaySubtitle = draft.subtitle.trim();
  const displayPrompt = draft.pledge_statement.trim() || (draft.submission_type === 'textarea' ? DEFAULT_REVIEW_PROMPT : DEFAULT_PLEDGE_STATEMENT);
  const effectivePreviewMode = resolveEffectivePreviewMode(
    previewMode,
    draft.kiosk_config.attract_enabled
  );
  const scheme = effectivePreviewMode === 'wall' ? baseScheme : { ...baseScheme, ...kioskColors(kiosk) };
  const showNameOnWall = draft.show_pledge_names && draft.fields_config.name.enabled;
  const submissionDefaults = resolveSubmissionDefaults(draft.submission_type);
  const attractHeadline =
    !draft.kiosk_config.attract_headline.trim() ||
    draft.kiosk_config.attract_headline === DEFAULT_KIOSK_CONFIG.attract_headline ||
    draft.kiosk_config.attract_headline === resolveSubmissionDefaults('illustration').attractHeadline ||
    draft.kiosk_config.attract_headline === resolveSubmissionDefaults('textarea').attractHeadline
      ? submissionDefaults.attractHeadline
      : draft.kiosk_config.attract_headline;
  const attractSubtext = draft.kiosk_config.attract_subtext.trim();
  const sampleReviewInput = 'A lovely evening. We felt at home from the moment we arrived.';

  const enabledFields = FIELDS_CONFIG_KEYS
    .filter((key) => draft.fields_config[key].enabled)
    .map((key) => ({
      key,
      label: draft.fields_config[key].label.trim() || key,
      required: draft.fields_config[key].required,
      isPrivate: key === 'email' || key === 'phone',
    }));

  const headerBg =
    draft.default_theme === 'dark' ? scheme['primary-container'] : scheme['primary'];
  const headerBgEnd =
    draft.default_theme === 'dark' ? scheme['secondary-container'] : scheme['secondary'];
  const headerText =
    draft.default_theme === 'dark' ? scheme['on-primary-container'] : scheme['on-primary'];

  return (
    <div style={{ '--color-amber-500': colors.accent_color } as React.CSSProperties} className="flex flex-col gap-3 rounded-[24px] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
            Live Preview
          </span>
          {effectivePreviewMode === 'wall' && (
            <Button
              type="button"
              variant="text"
              size="xs"
              onClick={() => setReplayKey((k) => k + 1)}
              startIcon={<RotateCcw className="h-3 w-3" />}
              aria-label={draft.submission_type === 'textarea' ? 'Replay review reveal preview' : 'Replay signature preview'}
            >
              Replay
            </Button>
          )}
        </div>

        <ButtonGroup
          variant="connected"
          size="xs"
          selectionMode="single"
          selectionRequired
          aria-label="Preview screen"
          value={effectivePreviewMode}
          onChange={(_ev, val) => {
            if (val === 'wall' || val === 'kiosk' || val === 'attract') {
              onPreviewModeChange(val);
            }
          }}
        >
          <Button type="button" value="wall" variant="outlined" size="xs">
            <span className="inline-flex items-center gap-1">
              <Monitor className="h-3.5 w-3.5" />
              <span>Wall</span>
            </span>
          </Button>
          <Button type="button" value="kiosk" variant="outlined" size="xs">
            <span className="inline-flex items-center gap-1">
              <Smartphone className="h-3.5 w-3.5" />
              <span>Kiosk</span>
            </span>
          </Button>
          {draft.kiosk_config.attract_enabled && (
            <Button type="button" value="attract" variant="outlined" size="xs">
              <span className="inline-flex items-center gap-1">
                <PenLine className="h-3.5 w-3.5" />
                <span>Attract</span>
              </span>
            </Button>
          )}
        </ButtonGroup>
      </div>

      {effectivePreviewMode === 'wall' ? (
        <>
        <div
          style={{
            background: styleSpec?.boardBackground ?? colors.board_color ?? scheme['surface'],
            color: styleSpec ? styleSpec.boardTextColor : scheme['on-surface'],
            borderColor: scheme['outline-variant'],
          }}
          className={`relative flex w-full flex-col overflow-hidden rounded-2xl border shadow-sm ${isReview ? 'wizard-review-board' : 'aspect-[16/11]'}`}
        >
          {draft.show_showcase_header && (
            <div
              style={{
                background: `linear-gradient(95deg, ${headerBg}, ${headerBgEnd})`,
                color: headerText,
                borderBottom: `2px solid ${colors.accent_color ?? scheme['tertiary']}`,
              }}
              className="flex shrink-0 items-center justify-between gap-2 px-3 py-2"
            >
              <div className="flex min-w-0 items-center gap-2">
                {draft.logo_data_url && (
                  <div className="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-md bg-white/95 p-0.5">
                    <img
                      src={draft.logo_data_url}
                      alt=""
                      className="h-full w-full object-contain"
                    />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="truncate font-brand text-[11px] font-bold leading-tight">
                    {displayTitle}
                  </div>
                  {displaySubtitle && (
                    <div className="truncate text-[9px] opacity-85">{displaySubtitle}</div>
                  )}
                </div>
              </div>
              <span
                style={{
                  backgroundColor: 'rgba(0, 0, 0, 0.18)',
                }}
                className="shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold"
              >
                {isReview ? '4 Reviews' : '4 Pledges'}
              </span>
            </div>
          )}

          <div className="flex min-h-0 flex-1 flex-col justify-between p-2.5">
            {draft.engagement_config.goal_enabled && (
              <div
                style={{
                  backgroundColor: scheme['surface-container-low'],
                  borderColor: scheme['outline-variant'],
                  color: scheme['on-surface'],
                }}
                className="mx-auto mb-2 flex w-full max-w-[92%] items-center gap-2 rounded-xl border px-2.5 py-1 shadow-2xs"
              >
                <span
                  style={{ color: scheme['primary'] }}
                  className="truncate text-[9px] font-bold uppercase tracking-wider"
                >
                  {draft.engagement_config.goal_label}
                </span>
                <div
                  style={{ backgroundColor: scheme['surface-container-highest'] }}
                  className="h-1.5 flex-1 overflow-hidden rounded-full"
                >
                  <div
                    style={{ backgroundColor: scheme['primary'] }}
                    className="h-full w-3/5 rounded-full"
                  />
                </div>
                <span className="shrink-0 text-[9px] font-bold">
                  4 / {draft.engagement_config.goal_target}
                </span>
              </div>
            )}

            <div className="grid min-h-0 flex-1 grid-cols-2 gap-2" data-review-grid={isReview || undefined}>
              {SAMPLE_PLEDGES.map((sample) => {
                const cardStyle = styleSpec
                  ? getWallStyleCardPresentation(styleSpec, sample.id, Boolean(sample.isNewest))
                  : null;
                const baseTilt = isCollage ? sample.tilt : cardStyle?.tilt ?? 0;
                const { transition: highlightTransition, ...highlightTarget } =
                  styleAnim.cardHighlight(baseTilt);
                const animateNewest = Boolean(sample.isNewest && !reduceMotion);
                const needsTopInset = hangingTag || wallStyle === 'corkboard';

                return (
                  <motion.div
                    key={`${sample.id}-${wallStyle}-${replayKey}`}
                    initial={
                      animateNewest
                        ? { opacity: 0.75, scale: 0.9, y: -4, rotate: baseTilt - 2 }
                        : false
                    }
                    animate={
                      animateNewest
                        ? highlightTarget
                        : { opacity: 1, x: 0, y: 0, scale: 1, rotate: baseTilt }
                    }
                    transition={animateNewest ? highlightTransition : { duration: 0.25 }}
                    style={{
                      background: cardStyle
                        ? cardStyle.background
                        : !floating ? surface ?? scheme['surface-container-lowest'] : undefined,
                      borderColor:
                        !isThemed && !floating
                          ? colors.accent_color ?? (sample.isNewest ? scheme['primary'] : scheme['outline-variant'])
                          : undefined,
                      transformOrigin: styleAnim.transformOrigin,
                      filter: cardStyle?.filter,
                    }}
                    className={[
                      'relative flex min-h-0 flex-col justify-between overflow-hidden',
                      !isThemed && !floating && 'rounded-xl border shadow-2xs',
                      isThemed
                        ? needsTopInset
                          ? 'px-2 pt-3.5 pb-1.5'
                          : wallStyle === 'guestbook'
                            ? 'py-2 pl-2 pr-3'
                            : 'p-2'
                        : 'p-2',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  >
                    {sample.isNewest && !reduceMotion && styleAnim.overlayEffect !== 'none' && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]"
                      >
                        <div
                          className={
                            styleAnim.overlayEffect === 'gold-sheen'
                              ? 'wall-fx-sheen'
                              : styleAnim.overlayEffect === 'blueprint-scan'
                                ? 'wall-fx-scan'
                                : 'wall-fx-parchment'
                          }
                        />
                      </div>
                    )}

                    <div style={{ backgroundColor: !isThemed && !floating ? surface : undefined }} className={[
                      'min-h-0 flex-1 overflow-hidden',
                      isReview && hangingTag ? 'grid grid-rows-[0.35fr_1fr]' : 'flex items-center justify-center',
                      !isThemed && !floating && 'rounded-lg bg-white p-1',
                    ].filter(Boolean).join(' ')}>
                      {isReview
                        ? <ReviewCard
                            text={sample.review}
                            rating={4}
                            name={showNameOnWall ? sample.name : null}
                            organization={draft.fields_config.organization.enabled ? sample.org : null}
                            compact
                            cardStyle={{
                              background: 'transparent',
                              color: ink ?? cardStyle?.nameColor ?? (floating ? scheme['on-surface'] : '#111827'),
                            }}
                            className={`h-full border-0 shadow-none ${hangingTag ? 'row-start-2' : ''} ${wallStyle === 'guestbook' ? '[&_footer]:pr-[12%]' : ''}`}
                          />
                        : <svg viewBox="0 0 60 24" className="h-5 w-full" fill="none" aria-hidden="true"><path d={sample.path} stroke={ink ?? (cardStyle ? cardStyle.inkColor : floating ? scheme['on-surface'] : '#111827')} strokeWidth="2.3" strokeLinecap="round" /></svg>}
                    </div>

                    {draft.submission_type !== 'textarea' && (showNameOnWall || draft.fields_config.organization.enabled) && (
                      <div className="mt-0.5 text-center leading-tight">
                        {showNameOnWall && (
                          <div
                            style={{
                              color: ink ?? cardStyle?.nameColor ?? scheme['on-surface'],
                            }}
                            className="truncate font-brand text-[9px] font-bold uppercase tracking-wide"
                          >
                            {sample.name}
                          </div>
                        )}
                        {draft.fields_config.organization.enabled && (
                          <div
                            style={{
                              color: ink ?? cardStyle?.subTextColor ?? scheme['on-surface-variant'],
                            }}
                            className="truncate text-[8px]"
                          >
                            {sample.org}
                          </div>
                        )}
                      </div>
                    )}
                  </motion.div>
                );
              })}
            </div>

            {draft.engagement_config.show_message_ticker && (
              <div
                style={{
                  backgroundColor: scheme['surface-container-low'],
                  borderColor: scheme['outline-variant'],
                  color: scheme['on-surface'],
                }}
                className="mx-auto mt-2 w-full max-w-[92%] truncate rounded-xl border px-2.5 py-1 text-center text-[9px] font-medium shadow-2xs"
              >
                “Proud to sign and support!” — Elena R.
              </div>
            )}
          </div>
        </div>
        {draft.submission_type === 'textarea' && (
          <section
            aria-label="Review reveal spotlight preview"
            className="flex flex-col gap-2 rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] p-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">Spotlight reveal · {REVIEW_ANIMATION_OPTIONS.find(({ value }) => value === draft.review_animation)?.label}</span>
              <span className="text-[10px] text-[var(--md-sys-color-on-surface-variant)]">Preview only</span>
            </div>
            <ReviewReveal preview
              key={`${draft.review_animation}-${wallStyle}-${replayKey}`}
              text={SAMPLE_PLEDGES[3].review}
              animation={draft.review_animation ?? DEFAULT_REVIEW_ANIMATION}
              spotlightSeconds={5}
              rating={5}
              name={showNameOnWall ? SAMPLE_PLEDGES[3].name : null}
              organization={draft.fields_config.organization.enabled ? SAMPLE_PLEDGES[3].org : null}
              replayKey={replayKey}
              cardStyle={spotlightPresentation ? {
                background: spotlightPresentation.background,
                color: spotlightPresentation.nameColor,
                padding: hangingTag ? '5rem 11% 2rem' : 'max(2rem, 8cqi) 11%',
              } : { backgroundColor: surface, color: ink }}
              className={`max-h-none overflow-visible ${wallStyle === 'guestbook' ? '[&_footer]:pr-[12%]' : ''}`}
            />
          </section>
        )}
        </>
      ) : effectivePreviewMode === 'attract' ? (
        <button
          type="button"
          onClick={() => onPreviewModeChange('kiosk')}
          aria-label="Preview idle attract screen. Click to switch back to guest kiosk form."
          style={{
            background: kioskBackground,
            backgroundColor: scheme['surface'],
            color: scheme['on-surface'],
            borderColor: scheme['outline-variant'],
          }}
          className="relative flex min-h-56 w-full cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-2xl border p-4 text-center shadow-sm transition-opacity hover:opacity-95"
        >
          <span
            style={{
              backgroundColor: scheme['surface-container-high'],
              color: scheme['on-surface-variant'],
            }}
            className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-semibold"
          >
            <Clock className="h-2.5 w-2.5" />
            After {draft.kiosk_config.attract_idle_seconds}s idle
          </span>

          {logo && (
            <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-1 shadow-xs ring-1 ring-black/10">
              <img src={logo} alt="" className="h-full w-full object-contain" />
            </div>
          )}

          <div style={{ backgroundColor: panel ? scheme['surface-container-low'] : undefined }} className="max-w-[90%] space-y-1 rounded-xl p-1">
            <div
              style={{ color: kiosk.surface_color || kiosk.text_color ? scheme['on-surface'] : scheme['primary'] }}
              className="truncate text-[9px] font-bold uppercase tracking-widest"
            >
              {kiosk.heading?.trim() || displayTitle}
            </div>
            <div className="line-clamp-2 font-brand text-sm font-extrabold leading-tight">
              {attractHeadline}
            </div>
            {attractSubtext && (
              <p
                style={{ color: scheme['on-surface-variant'] }}
                className="mx-auto line-clamp-2 max-w-[85%] text-[10px] leading-snug"
              >
                {attractSubtext}
              </p>
            )}
            <p className="mx-auto line-clamp-1 max-w-[90%] font-brand text-[10px] italic opacity-85">
              “{kiosk.welcome_text?.trim() || displayPrompt}”
            </p>
          </div>

          <span
            style={{
              backgroundColor: scheme['primary'],
              color: scheme['on-primary'],
            }}
            className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-[10px] font-bold shadow-sm"
          >
            <PenLine className="h-3 w-3" />
            <span>{draft.submission_type === 'textarea' ? 'Tap to leave a review' : 'Tap anywhere to sign'}</span>
          </span>
        </button>
      ) : (
        <div
          style={{
            background: kioskBackground,
            backgroundColor: scheme['surface'],
            color: scheme['on-surface'],
            borderColor: scheme['outline-variant'],
          }}
          className="flex min-h-56 w-full flex-col justify-between overflow-hidden rounded-2xl border p-3 shadow-sm"
        >
          <div style={{ backgroundColor: kiosk.surface_color || (kioskBackground ? scheme['surface-container-low'] : undefined) }} className="flex items-start gap-2.5 rounded-lg p-1">
            {logo && (
              <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white p-1 shadow-2xs">
                <img src={logo} alt="" className="h-full w-full object-contain" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="truncate font-brand text-xs font-extrabold">{kiosk.heading?.trim() || displayTitle}</div>
              <p
                style={{ color: scheme['on-surface-variant'] }}
                className="line-clamp-2 text-[10px] leading-snug"
              >
                {kiosk.welcome_text?.trim() || displayPrompt}
              </p>
            </div>
          </div>

          {enabledFields.length > 0 && (
            <div className="my-2 flex flex-wrap gap-1.5">
              {enabledFields.map((field) => (
                <span
                  key={field.key}
                  style={{
                    backgroundColor: scheme['surface-container-low'],
                    borderColor: scheme['outline-variant'],
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px]"
                >
                  <span>
                    {field.label}
                    {field.required ? ' *' : ''}
                  </span>
                  {field.isPrivate && (
                    <span
                      style={{
                        backgroundColor: scheme['secondary-container'],
                        color: scheme['on-secondary-container'],
                      }}
                      className="rounded px-1 text-[8px] font-semibold"
                    >
                      Private
                    </span>
                  )}
                </span>
              ))}
            </div>
          )}

          <div style={isReview && kiosk.surface_color ? { backgroundColor: kiosk.surface_color, color: scheme['on-surface'] } : undefined}
            className="flex flex-1 flex-col justify-center rounded-xl border border-black/10 bg-white px-4 py-2 text-slate-800 shadow-inner">
            {draft.submission_type === 'textarea' ? (
              <><div className="mb-1 text-[9px] font-medium">Your review</div><textarea readOnly aria-label="Preview review input" value={sampleReviewInput} maxLength={MAX_REVIEW_LENGTH} rows={2} className="w-full resize-none rounded-md border border-slate-200 bg-transparent p-2 text-[10px] leading-relaxed text-inherit" /><div className="mt-1 flex items-center justify-between text-[8px] opacity-80"><span>Optional rating: <span style={{ color: rating }}>★★★★☆</span></span><span>{sampleReviewInput.length}/{MAX_REVIEW_LENGTH}</span></div>{draft.fields_config.message.enabled && <div className="mt-2"><label className="mb-1 block text-[9px] font-medium text-slate-700">{draft.fields_config.message.label || 'Extra note'}</label><textarea readOnly aria-label={`Preview ${draft.fields_config.message.label || 'extra note'} input`} value="The team made us feel welcome." rows={1} className="w-full resize-none rounded-md border border-slate-200 bg-white p-2 text-[9px] text-slate-800" /></div>}</>
            ) : <><svg viewBox="0 0 180 42" className="mx-auto h-9 w-full max-w-[180px]" fill="none" aria-hidden="true"><path d="M 14 29 Q 36 8 64 25 T 118 19 T 166 22" stroke="#111827" strokeWidth="3" strokeLinecap="round" /></svg><div className="text-center text-[9px] text-slate-400">Sign here with finger or stylus</div></>}
          </div>

          <div className="mt-2 flex items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1 text-[9px]">
              {draft.require_moderation && (
                <span
                  style={{
                    backgroundColor: scheme['secondary-container'],
                    color: scheme['on-secondary-container'],
                  }}
                  className="inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 font-semibold"
                >
                  <ShieldCheck className="h-2.5 w-2.5" />
                  Approve first
                </span>
              )}
              {draft.kiosk_config.lock_enabled && (
                <span
                  style={{
                    backgroundColor: scheme['secondary-container'],
                    color: scheme['on-secondary-container'],
                  }}
                  className="inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 font-semibold"
                >
                  <Lock className="h-2.5 w-2.5" />
                  Kiosk lock
                </span>
              )}
              {draft.kiosk_config.attract_enabled && (
                <button
                  type="button"
                  onClick={() => onPreviewModeChange('attract')}
                  style={{
                    backgroundColor: scheme['secondary-container'],
                    color: scheme['on-secondary-container'],
                  }}
                  className="inline-flex cursor-pointer items-center gap-0.5 rounded-full px-2 py-0.5 font-semibold hover:opacity-90"
                >
                  <Clock className="h-2.5 w-2.5" />
                  Attract {draft.kiosk_config.attract_idle_seconds}s
                </button>
              )}
              {draft.engagement_config.keepsake_enabled && (
                <span
                  style={{
                    backgroundColor: scheme['surface-container-high'],
                    color: scheme['on-surface-variant'],
                  }}
                  className="rounded-full px-2 py-0.5 font-medium"
                >
                  Keepsake
                </span>
              )}
            </div>

            <span
              style={{
                backgroundColor: scheme['primary'],
                color: scheme['on-primary'],
              }}
              className="max-w-full break-words rounded-full px-3 py-1 font-brand text-[10px] font-bold"
            >
              {kiosk.submit_label?.trim() || (isReview ? 'Submit Review' : 'Submit Pledge')}
            </span>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--md-sys-color-surface-container)] px-2.5 py-0.5 font-semibold text-[var(--md-sys-color-on-surface)]">
          <Sparkles className="h-3 w-3 text-[var(--md-sys-color-primary)]" />
          {styleOption.label} · {styleOption.animationLabel}
        </span>
        <span className="rounded-full bg-[var(--md-sys-color-surface-container)] px-2.5 py-0.5">
          {isCollage ? 'Collage' : 'Grid'}
        </span>
        <span className="rounded-full bg-[var(--md-sys-color-surface-container)] px-2.5 py-0.5">
          {draft.default_theme === 'dark' ? 'Dark' : 'Light'}
        </span>
        <span className="rounded-full bg-[var(--md-sys-color-secondary-container)] px-2.5 py-0.5 font-medium text-[var(--md-sys-color-on-secondary-container)]">
          {effectivePreviewMode === 'attract'
            ? `Showing Idle Attract (${draft.kiosk_config.attract_idle_seconds}s)`
            : effectivePreviewMode === 'kiosk'
              ? 'Showing Guest Kiosk'
              : draft.submission_type === 'textarea'
                ? 'Showing Review Wall'
                : 'Showing Signature Wall'}
        </span>
      </div>
    </div>
  );
}
