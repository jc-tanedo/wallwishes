import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect } from 'react-native-svg';
import { Clock, Lock, PenLine, ShieldCheck, Sparkles } from 'lucide-react-native';
import { canFloat, classicSurface, kioskColors, kioskPresentation, wallInk } from '@wallwishes/branding';
import { DEFAULT_KIOSK_CONFIG } from '@wallwishes/session-config';
import { REVIEW_ANIMATION_OPTIONS, resolveSubmissionDefaults } from '@wallwishes/review';
import { FIELDS_CONFIG_KEYS, getWallStyleOption } from '@wallwishes/types';
import {
  resolveEffectivePreviewMode,
  type WallWizardDraft,
  type WizardPreviewMode,
} from '@wallwishes/wall-wizard';
import { FONTS, useAppTheme } from '@/context/ThemeContext';
import { buildM3Palette } from '@/lib/m3-theme';
import { M3Card } from './M3Card';
import { M3SegmentedButtons } from './M3SegmentedButtons';

export function WallWizardPreview({
  draft,
  previewMode,
  onPreviewModeChange,
}: {
  draft: WallWizardDraft;
  previewMode: WizardPreviewMode;
  onPreviewModeChange: (mode: WizardPreviewMode) => void;
}) {
  const { palette } = useAppTheme();
  const [selectedRating, setSelectedRating] = useState<number | null>(4);
  const [reducedMotion, setReducedMotion] = useState(false);
  const revealOpacity = useRef(new Animated.Value(1)).current;
  const revealOffset = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (active) setReducedMotion(value);
    }).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReducedMotion);
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (draft.submission_type !== 'textarea') return;
    if (reducedMotion) {
      revealOpacity.setValue(1);
      revealOffset.setValue(0);
      return;
    }
    revealOpacity.setValue(0.25);
    revealOffset.setValue(8);
    const reveal = Animated.parallel([
      Animated.timing(revealOpacity, { toValue: 1, duration: draft.review_animation === 'typewriter' ? 650 : 900, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(revealOffset, { toValue: 0, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]);
    reveal.start();
    return () => reveal.stop();
  }, [draft.submission_type, draft.review_animation, reducedMotion, revealOpacity, revealOffset]);
  const basePalette = useMemo(
    () => buildM3Palette(draft.seed_color, draft.default_theme),
    [draft.seed_color, draft.default_theme]
  );

  const wallStyle = draft.engagement_config.wall_style ?? 'classic';
  const styleOption = getWallStyleOption(wallStyle);
  const isClassic = wallStyle === 'classic';
  const isCollage = draft.engagement_config.wall_layout === 'collage';
  const defaults = resolveSubmissionDefaults(draft.submission_type);
  const displayTitle = draft.title.trim() || defaults.title;
  const displayPrompt = draft.pledge_statement.trim() || defaults.prompt;
  const selectedReveal = REVIEW_ANIMATION_OPTIONS.find(
    (option) => option.value === draft.review_animation
  );
  const effectivePreviewMode = resolveEffectivePreviewMode(
    previewMode,
    draft.kiosk_config.attract_enabled
  );
  const colors = draft.engagement_config;
  const accentColor = colors.accent_color || styleOption.preview.accent;
  const kiosk = draft.kiosk_config;
  const { rating: ratingColor, panel } = kioskPresentation(kiosk);
  const brand = kioskColors(kiosk);
  const screenPalette = effectivePreviewMode === 'wall' ? basePalette : {
    ...basePalette,
    primary: brand.primary ?? basePalette.primary,
    onPrimary: brand['on-primary'] ?? basePalette.onPrimary,
    surface: brand.surface ?? basePalette.surface,
    surfaceContainerLow: kiosk.surface_color || basePalette.surfaceContainerLow,
    surfaceContainerLowest: kiosk.surface_color || basePalette.surfaceContainerLowest,
    onSurface: brand['on-surface'] ?? basePalette.onSurface,
    onSurfaceVariant: brand['on-surface-variant'] ?? basePalette.onSurfaceVariant,
  };
  const kioskLogo = kiosk.logo_data_url || draft.logo_data_url;
  const kioskBackdrop = kiosk.background_data_url && (
    <Image source={{ uri: kiosk.background_data_url }} resizeMode="cover"
      style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]} />
  );
  const showNameOnWall = draft.show_pledge_names && draft.fields_config.name.enabled;
  const attractHeadline =
    draft.kiosk_config.attract_headline.trim() || defaults.attractHeadline || DEFAULT_KIOSK_CONFIG.attract_headline;
  const attractSubtext = draft.kiosk_config.attract_subtext.trim();

  const boardColor = colors.board_color ?? (isClassic ? screenPalette.surface : styleOption.preview.board);
  const boardBorder = isClassic ? screenPalette.outlineVariant : styleOption.preview.boardBorder;
  const floating = draft.floating_signatures && canFloat(colors);
  const cardBg = isClassic
    ? floating ? 'transparent' : classicSurface(colors, false) ?? screenPalette.surfaceContainerLowest
    : colors.card_color ?? styleOption.preview.card;
  const cardBorder = colors.accent_color ?? (isClassic ? screenPalette.outlineVariant : styleOption.preview.cardBorder);
  const inkColor = wallInk(colors, floating) ?? (isClassic
    ? draft.floating_signatures
      ? screenPalette.onSurface
      : '#111827'
    : styleOption.preview.ink);
  const nameColor = wallInk(colors, floating) ?? (isClassic ? screenPalette.onSurface : styleOption.preview.ink);

  const enabledFields = FIELDS_CONFIG_KEYS
    .filter((key) => draft.fields_config[key].enabled)
    .map((key) => ({
      key,
      label: draft.fields_config[key].label.trim() || key,
      required: draft.fields_config[key].required,
    }));

  return (
    <M3Card style={styles.container}>
      <View style={styles.topRow}>
        <Text
          style={[
            styles.eyebrow,
            { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyBold },
          ]}
        >
          LIVE PREVIEW
        </Text>
        <View style={[styles.toggleWrap, draft.kiosk_config.attract_enabled && styles.toggleWrapWide]}>
          <M3SegmentedButtons
            value={effectivePreviewMode}
            onChange={onPreviewModeChange}
            options={
              draft.kiosk_config.attract_enabled
                ? [
                    { value: 'wall', label: 'Wall' },
                    { value: 'kiosk', label: 'Kiosk' },
                    { value: 'attract', label: 'Attract' },
                  ]
                : [
                    { value: 'wall', label: 'Wall' },
                    { value: 'kiosk', label: 'Kiosk' },
                  ]
            }
          />
        </View>
      </View>

      {effectivePreviewMode === 'wall' ? (
        <View
          style={[
            styles.stageBox,
            {
              backgroundColor: boardColor,
              borderColor: boardBorder,
            },
          ]}
        >
          {draft.show_showcase_header && (
            <View
              style={[
                styles.headerBar,
                {
                  backgroundColor:
                    draft.default_theme === 'dark'
                      ? screenPalette.primaryContainer
                      : screenPalette.primary,
                },
              ]}
            >
              {draft.logo_data_url ? (
                <Image source={{ uri: draft.logo_data_url }} style={styles.headerLogo} />
              ) : null}
              <Text
                numberOfLines={1}
                style={[
                  styles.headerTitle,
                  {
                    color:
                      draft.default_theme === 'dark'
                        ? screenPalette.onPrimaryContainer
                        : screenPalette.onPrimary,
                    fontFamily: FONTS.brandBold,
                  },
                ]}
              >
                {displayTitle}
              </Text>
              <View style={styles.countPill}>
                <Text
                  style={[
                    styles.countPillText,
                    {
                      color:
                        draft.default_theme === 'dark'
                          ? screenPalette.onPrimaryContainer
                          : screenPalette.onPrimary,
                      fontFamily: FONTS.bodyBold,
                    },
                  ]}
                >
                  4
                </Text>
              </View>
            </View>
          )}

          {draft.engagement_config.goal_enabled && (
            <View
              style={[
                styles.goalBar,
                {
                  backgroundColor: screenPalette.surfaceContainerLow,
                  borderColor: screenPalette.outlineVariant,
                },
              ]}
            >
              <Text
                numberOfLines={1}
                style={[
                  styles.goalText,
                  { color: screenPalette.primary, fontFamily: FONTS.bodyBold },
                ]}
              >
                {draft.engagement_config.goal_label}
              </Text>
              <View
                style={[
                  styles.goalTrack,
                  { backgroundColor: screenPalette.surfaceContainerHighest },
                ]}
              >
                <View style={[styles.goalFill, { backgroundColor: screenPalette.primary }]} />
              </View>
              <Text
                style={[
                  styles.goalCount,
                  { color: screenPalette.onSurface, fontFamily: FONTS.bodyBold },
                ]}
              >
                4/{draft.engagement_config.goal_target}
              </Text>
            </View>
          )}

          <View style={styles.svgStage}>
            {draft.submission_type === 'textarea' ? (
              <Animated.View style={[styles.reviewSample, { backgroundColor: cardBg, borderColor: floating ? 'transparent' : cardBorder, opacity: revealOpacity, transform: [{ translateY: revealOffset }] }]}>
                <View style={styles.reviewArtRow}>
                  <Svg viewBox="0 0 180 28" width="100%" height={28}>
                    <Rect x="0" y="0" width="180" height="28" rx="8" fill={cardBg} />
                    {draft.review_animation === 'constellation' ? (
                      <>
                        {[20, 42, 74, 106, 138, 164].map((x, index) => (
                          <Circle key={x} cx={x} cy={index % 2 ? 8 : 19} r={index === 2 ? 3 : 1.8} fill={accentColor} opacity={0.85} />
                        ))}
                        <Path d="M20 19 L42 8 L74 19 L106 8 L138 19 L164 8" fill="none" stroke={accentColor} strokeOpacity={0.45} strokeWidth={1} />
                      </>
                    ) : draft.review_animation === 'ink-bloom' ? (
                      <>
                        <Circle cx="90" cy="14" r="13" fill={accentColor} opacity={0.12} />
                        <Circle cx="90" cy="14" r="8" fill={accentColor} opacity={0.22} />
                        <Circle cx="90" cy="14" r="3" fill={accentColor} />
                      </>
                    ) : draft.review_animation === 'handwritten' ? (
                      <>
                        <Path d="M18 17 C34 4 43 23 59 12 S83 7 94 16 S119 21 132 10 S151 8 163 15" fill="none" stroke={accentColor} strokeWidth={2.4} strokeLinecap="round" />
                        <Circle cx="18" cy="17" r={2} fill={accentColor} />
                      </>
                    ) : draft.review_animation === 'living-typography' ? (
                      <>
                        <Rect x="22" y="10" width="28" height="8" rx={4} fill={accentColor} opacity={0.28} />
                        <Rect x="56" y="6" width="66" height="16" rx={8} fill={accentColor} opacity={0.62} />
                        <Rect x="128" y="10" width="30" height="8" rx={4} fill={accentColor} opacity={0.34} />
                      </>
                    ) : (
                      <>
                        <Rect x="12" y="7" width={draft.review_animation === 'kinetic' ? 48 : 34} height={draft.review_animation === 'kinetic' ? 18 : 14} rx={draft.review_animation === 'sticky-note' ? 2 : draft.review_animation === 'typewriter' ? 0 : 7} fill={accentColor} opacity={0.2} />
                        <Rect x="52" y="7" width={draft.review_animation === 'kinetic' ? 82 : 74} height={draft.review_animation === 'kinetic' ? 14 : 14} rx={draft.review_animation === 'typewriter' ? 0 : 7} fill={accentColor} opacity={0.52} />
                        <Rect x="132" y="7" width={draft.review_animation === 'kinetic' ? 28 : 36} height={draft.review_animation === 'kinetic' ? 10 : 14} rx={draft.review_animation === 'sticky-note' ? 2 : draft.review_animation === 'typewriter' ? 0 : 7} fill={accentColor} opacity={0.28} />
                      </>
                    )}
                  </Svg>
                </View>
                <Text numberOfLines={2} style={[styles.reviewQuote, { color: inkColor, fontFamily: FONTS.brandBold }]}>
                  “A beautiful evening that made every guest feel welcome.”
                </Text>
                <View style={styles.reviewMetaRow}>
                  <Text style={[styles.reviewStars, { color: accentColor }]}>★★★★★</Text>
                  {showNameOnWall && (
                    <Text numberOfLines={1} style={[styles.reviewName, { color: nameColor, fontFamily: FONTS.bodyMedium }]}>
                      Elena R.
                    </Text>
                  )}
                </View>
                <Text numberOfLines={1} style={[styles.reviewRevealLabel, { color: nameColor, fontFamily: FONTS.bodyMedium }]}>
                  {selectedReveal?.label ?? 'Living Typography'}
                </Text>
              </Animated.View>
            ) : (
            <Svg viewBox="0 0 180 86" width="100%" height="100%">
              {wallStyle === 'blueprint' && (
                <>
                  <Line x1="36" y1="0" x2="36" y2="86" stroke="#BFE2FF" strokeOpacity={0.2} strokeWidth={0.8} />
                  <Line x1="90" y1="0" x2="90" y2="86" stroke="#BFE2FF" strokeOpacity={0.2} strokeWidth={0.8} />
                  <Line x1="144" y1="0" x2="144" y2="86" stroke="#BFE2FF" strokeOpacity={0.2} strokeWidth={0.8} />
                  <Line x1="0" y1="43" x2="180" y2="43" stroke="#BFE2FF" strokeOpacity={0.2} strokeWidth={0.8} />
                </>
              )}
              {wallStyle === 'pegboard' && (
                <>
                  {[24, 60, 96, 132, 162].map((cx) =>
                    [18, 44, 70].map((cy) => (
                      <Circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={2} fill="#462A14" fillOpacity={0.5} />
                    ))
                  )}
                </>
              )}
              {wallStyle === 'plaques' && (
                <Rect x="0" y="9" width="180" height="5" fill={boardBorder} fillOpacity={0.35} />
              )}

              {[0, 1].map((idx) => {
                const x = idx === 0 ? 14 : 96;
                const y = 13;
                const w = 70;
                const h = 60;
                const cx = x + w / 2;
                const tilt = isCollage ? (idx === 0 ? -4 : 3.5) : wallStyle === 'corkboard' ? (idx === 0 ? -2 : 2) : 0;
                const fill = colors.card_color || (wallStyle === 'corkboard' && idx === 1 ? '#81D6FA' : cardBg);
                const accent = colors.accent_color || (wallStyle === 'corkboard' && idx === 1 ? '#168BB7' : accentColor);
                const showCardFrame = !floating;

                return (
                  <G key={idx} transform={`rotate(${tilt} ${cx} ${y + h / 2})`}>
                    {wallStyle === 'plaques' ? (
                      <>
                        <Line x1={cx} y1="2" x2={cx} y2="18" stroke={accent} strokeWidth={2} />
                        <Path
                          d={`M ${cx} 13 L ${x + w} 23 V ${y + h} H ${x} V 23 Z`}
                          fill={fill}
                          stroke={cardBorder}
                          strokeWidth={1.4}
                        />
                        <Circle cx={cx} cy="20" r={2.2} fill="#4F2F16" />
                      </>
                    ) : wallStyle === 'pegboard' ? (
                      <>
                        <Line x1={cx} y1="4" x2={cx} y2="18" stroke="#B99667" strokeWidth={1.8} />
                        <Path
                          d={`M ${x + 9} ${y} H ${x + w - 9} L ${x + w} ${y + 9} V ${y + h} H ${x} V ${y + 9} Z`}
                          fill={fill}
                          stroke={cardBorder}
                          strokeWidth={1.3}
                        />
                        <Circle cx={cx} cy={y + 7} r={2.5} fill={accent} />
                      </>
                    ) : showCardFrame ? (
                      <>
                        <Rect
                          x={x}
                          y={y}
                          width={w}
                          height={h}
                          rx={wallStyle === 'guestbook' || wallStyle === 'gala' || wallStyle === 'blueprint' ? 2 : 6}
                          fill={isClassic && !colors.card_color ? '#FFFFFF' : fill}
                          stroke={cardBorder}
                          strokeWidth={1.3}
                        />
                        {wallStyle === 'corkboard' && <Circle cx={cx} cy={y + 6} r={3} fill={accent} />}
                        {wallStyle === 'guestbook' && <Circle cx={x + w - 9} cy={y + h - 9} r={4.2} fill={accent} />}
                      </>
                    ) : null}

                    <Path
                      d={`M ${x + 12} ${y + 34} Q ${x + 26} ${y + 18} ${x + 38} ${y + 31} T ${x + 58} ${y + 26}`}
                      fill="none"
                      stroke={inkColor}
                      strokeWidth={2.5}
                      strokeLinecap="round"
                    />
                    {showNameOnWall && (
                      <Line
                        x1={x + 18}
                        y1={y + 47}
                        x2={x + w - 18}
                        y2={y + 47}
                        stroke={nameColor}
                        strokeOpacity={0.55}
                        strokeWidth={2.2}
                        strokeLinecap="round"
                      />
                    )}
                    {draft.fields_config.organization.enabled && (
                      <Line
                        x1={x + 23}
                        y1={y + 53}
                        x2={x + w - 23}
                        y2={y + 53}
                        stroke={nameColor}
                        strokeOpacity={0.35}
                        strokeWidth={1.6}
                        strokeLinecap="round"
                      />
                    )}
                  </G>
                );
              })}
            </Svg>
            )}
          </View>

          {draft.engagement_config.show_message_ticker && (
            <View
              style={[
                styles.tickerBar,
                {
                  backgroundColor: screenPalette.surfaceContainerLow,
                  borderColor: screenPalette.outlineVariant,
                },
              ]}
            >
              <Text
                numberOfLines={1}
                style={[
                  styles.tickerText,
                  { color: screenPalette.onSurface, fontFamily: FONTS.bodyMedium },
                ]}
              >
                {draft.submission_type === 'textarea'
                  ? '“A wonderful experience from start to finish.” — Elena R.'
                  : '“Proud to sign and support!” — Elena R.'}
              </Text>
            </View>
          )}
        </View>
      ) : effectivePreviewMode === 'attract' ? (
        <Pressable
          onPress={() => onPreviewModeChange('kiosk')}
          accessibilityRole="button"
          accessibilityLabel="Preview idle attract screen. Tap to switch to guest kiosk view."
          style={[
            styles.stageBox,
            styles.attractBox,
            {
              backgroundColor: screenPalette.surface,
              borderColor: screenPalette.outlineVariant,
            },
          ]}
        >
          {kioskBackdrop}
          <View
            style={[
              styles.attractDelayPill,
              { backgroundColor: kiosk.surface_color || screenPalette.surfaceContainerHigh },
            ]}
          >
            <Clock size={10} color={screenPalette.onSurfaceVariant} />
            <Text
              style={[
                styles.attractDelayText,
                { color: screenPalette.onSurfaceVariant, fontFamily: FONTS.bodyMedium },
              ]}
            >
              After {draft.kiosk_config.attract_idle_seconds}s idle
            </Text>
          </View>

          {kioskLogo ? (
            <View style={styles.attractLogoWrap}>
              <Image source={{ uri: kioskLogo }} style={styles.attractLogo} />
            </View>
          ) : null}

          <View style={{ alignItems: 'center', gap: 6, padding: 6, borderRadius: 10,
            backgroundColor: panel ? screenPalette.surfaceContainerLow : undefined }}>
            <Text
              numberOfLines={1}
              style={[
                styles.attractEyebrow,
                { color: kiosk.surface_color || kiosk.text_color ? screenPalette.onSurface : screenPalette.primary, fontFamily: FONTS.bodyBold },
              ]}
            >
              {kiosk.heading?.trim() || displayTitle}
            </Text>
            <Text
              numberOfLines={2}
              style={[
                styles.attractHeadline,
                { color: screenPalette.onSurface, fontFamily: FONTS.brandBold },
              ]}
            >
              {attractHeadline}
            </Text>
            {attractSubtext ? (
              <Text
                numberOfLines={2}
                style={[
                  styles.attractSubtext,
                  { color: screenPalette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
                ]}
              >
                {attractSubtext}
              </Text>
            ) : null}
            <Text
              numberOfLines={1}
              style={[
                styles.attractPrompt,
                { color: screenPalette.onSurface, fontFamily: FONTS.bodyRegular },
              ]}
            >
              “{kiosk.welcome_text?.trim() || displayPrompt}”
            </Text>
          </View>
          <View style={[styles.attractCta, { backgroundColor: screenPalette.primary }]}>
            <PenLine size={11} color={screenPalette.onPrimary} />
            <Text
              style={[
                styles.attractCtaText,
                { color: screenPalette.onPrimary, fontFamily: FONTS.brandBold },
              ]}
            >
              {draft.submission_type === 'textarea' ? 'Tap anywhere to review' : 'Tap anywhere to sign'}
            </Text>
          </View>
        </Pressable>
      ) : (
        <View
          style={[
            styles.stageBox,
            styles.kioskBox,
            {
              backgroundColor: screenPalette.surface,
              borderColor: screenPalette.outlineVariant,
            },
          ]}
        >
          {kioskBackdrop}
          <View style={[styles.kioskHeader, { backgroundColor: kiosk.surface_color || screenPalette.surfaceContainerLow }]}>
            {kioskLogo ? (
              <Image source={{ uri: kioskLogo }} style={styles.kioskLogo} />
            ) : null}
            <View style={styles.kioskTitleWrap}>
              <Text
                numberOfLines={1}
                style={[
                  styles.kioskTitle,
                  { color: screenPalette.onSurface, fontFamily: FONTS.brandBold },
                ]}
              >
                {kiosk.heading?.trim() || displayTitle}
              </Text>
              <Text
                numberOfLines={2}
                style={[
                  styles.kioskPrompt,
                  { color: screenPalette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
                ]}
              >
                {kiosk.welcome_text?.trim() || displayPrompt}
              </Text>
            </View>
          </View>

          {enabledFields.length > 0 && (
            <View style={styles.kioskFieldsRow}>
              {enabledFields.map((field) => (
                <View
                  key={field.key}
                  style={[
                    styles.kioskFieldChip,
                    {
                      backgroundColor: screenPalette.surfaceContainerLow,
                      borderColor: screenPalette.outlineVariant,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.kioskFieldText,
                      {
                        color: screenPalette.onSurface,
                        fontFamily: field.key === 'name' ? FONTS.bodyMedium : FONTS.bodyRegular,
                      },
                    ]}
                  >
                    {field.label}
                    {field.required ? ' *' : ''}
                  </Text>
                </View>
              ))}
            </View>
          )}

          {draft.submission_type === 'textarea' ? (
            <View style={[styles.reviewInput, { borderColor: screenPalette.outlineVariant, backgroundColor: screenPalette.surfaceContainerLowest }]}>
              <Text style={[styles.reviewInputLabel, { color: screenPalette.onSurfaceVariant, fontFamily: FONTS.bodyMedium }]}>Your review</Text>
              <Text numberOfLines={2} style={[styles.reviewInputText, { color: screenPalette.onSurface, fontFamily: FONTS.bodyRegular }]}>
                The team made the whole evening feel effortless. I would happily come back!
              </Text>
              <Text style={[styles.reviewCount, { color: screenPalette.onSurfaceVariant, fontFamily: FONTS.bodyRegular }]}>76 / 400 characters</Text>
            </View>
          ) : (
            <View style={styles.sigPad}>
              <Svg viewBox="0 0 180 42" width={150} height={34}>
                <Path
                  d="M 14 29 Q 36 8 64 25 T 118 19 T 166 22"
                  fill="none"
                  stroke="#111827"
                  strokeWidth={3}
                  strokeLinecap="round"
                />
              </Svg>
            </View>
          )}

          {draft.submission_type === 'textarea' && (
            <View style={[styles.ratingRow, { backgroundColor: screenPalette.surfaceContainerLow }]}>
              <Text style={[styles.ratingLabel, { color: screenPalette.onSurfaceVariant, fontFamily: FONTS.bodyMedium }]}>Optional rating</Text>
              <View style={styles.ratingStars}>
                {[1, 2, 3, 4, 5].map((rating) => (
                  <Pressable
                    key={rating}
                    accessibilityRole="button"
                    accessibilityLabel={`${rating} star${rating === 1 ? '' : 's'}${selectedRating === rating ? ', selected' : ''}`}
                    onPress={() => setSelectedRating(selectedRating === rating ? null : rating)}
                    hitSlop={4}
                  >
                    <Text style={[styles.ratingStar, { color: rating <= (selectedRating ?? 0) ? ratingColor ?? '#D18A20' : screenPalette.outlineVariant }]}>★</Text>
                  </Pressable>
                ))}
              </View>
              {selectedRating !== null && (
                <Pressable accessibilityRole="button" accessibilityLabel="Clear star rating" onPress={() => setSelectedRating(null)}>
                  <Text style={[styles.clearRating, { color: screenPalette.primary, fontFamily: FONTS.bodyMedium }]}>Clear</Text>
                </Pressable>
              )}
            </View>
          )}

          <View style={styles.kioskFooter}>
            <View style={styles.kioskBadges}>
              {draft.require_moderation && (
                <View style={[styles.statusBadge, { backgroundColor: screenPalette.secondaryContainer }]}>
                  <ShieldCheck size={10} color={screenPalette.onSecondaryContainer} />
                  <Text style={[styles.statusText, { color: screenPalette.onSecondaryContainer, fontFamily: FONTS.bodyBold }]}>
                    Approve first
                  </Text>
                </View>
              )}
              {draft.kiosk_config.lock_enabled && (
                <View style={[styles.statusBadge, { backgroundColor: screenPalette.secondaryContainer }]}>
                  <Lock size={10} color={screenPalette.onSecondaryContainer} />
                  <Text style={[styles.statusText, { color: screenPalette.onSecondaryContainer, fontFamily: FONTS.bodyBold }]}>
                    Kiosk lock
                  </Text>
                </View>
              )}
              {draft.kiosk_config.attract_enabled && (
                <Pressable
                  onPress={() => onPreviewModeChange('attract')}
                  style={[styles.statusBadge, { backgroundColor: screenPalette.secondaryContainer }]}
                >
                  <Clock size={10} color={screenPalette.onSecondaryContainer} />
                  <Text style={[styles.statusText, { color: screenPalette.onSecondaryContainer, fontFamily: FONTS.bodyBold }]}>
                    Attract {draft.kiosk_config.attract_idle_seconds}s
                  </Text>
                </Pressable>
              )}
            </View>
            <View style={[styles.submitPill, { backgroundColor: screenPalette.primary }]}>
              <Text style={[styles.submitPillText, { color: screenPalette.onPrimary, fontFamily: FONTS.brandBold }]}>
                {kiosk.submit_label?.trim() || (draft.submission_type === 'textarea' ? 'Submit Review' : 'Submit Pledge')}
              </Text>
            </View>
          </View>
        </View>
      )}

      <View style={styles.captionRow}>
        <View style={[styles.captionPill, { backgroundColor: palette.surfaceContainer }]}>
          <Sparkles size={11} color={palette.primary} />
          <Text style={[styles.captionText, { color: palette.onSurface, fontFamily: FONTS.bodyBold }]}>
            {styleOption.label} · {styleOption.animationLabel}
          </Text>
        </View>
        <View style={[styles.captionPill, { backgroundColor: palette.surfaceContainer }]}>
          <Text style={[styles.captionText, { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyMedium }]}>
            {isCollage ? 'Collage' : 'Grid'} · {draft.default_theme === 'dark' ? 'Dark' : 'Light'}
          </Text>
        </View>
        {effectivePreviewMode === 'attract' && (
          <View style={[styles.captionPill, { backgroundColor: palette.secondaryContainer }]}>
            <Text style={[styles.captionText, { color: palette.onSecondaryContainer, fontFamily: FONTS.bodyBold }]}>
              Idle Attract ({draft.kiosk_config.attract_idle_seconds}s)
            </Text>
          </View>
        )}
      </View>
    </M3Card>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 14,
    gap: 10,
  },
  topRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  eyebrow: {
    fontSize: 11,
    letterSpacing: 0.7,
  },
  toggleWrap: {
    width: 148,
  },
  toggleWrapWide: {
    width: 226,
  },
  stageBox: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    minHeight: 156,
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  headerLogo: {
    width: 18,
    height: 18,
    borderRadius: 4,
    backgroundColor: '#FFFFFF',
  },
  headerTitle: {
    flex: 1,
    fontSize: 11,
  },
  countPill: {
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.2)',
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  countPillText: {
    fontSize: 9,
  },
  goalBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 10,
    marginTop: 8,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  goalText: {
    fontSize: 9,
  },
  goalTrack: {
    flex: 1,
    height: 5,
    borderRadius: 999,
    overflow: 'hidden',
  },
  goalFill: {
    width: '60%',
    height: '100%',
  },
  goalCount: {
    fontSize: 9,
  },
  svgStage: {
    minHeight: 114,
    paddingHorizontal: 4,
    paddingVertical: 4,
    justifyContent: 'center',
  },
  reviewSample: {
    alignSelf: 'center',
    width: '92%',
    maxWidth: 320,
    minHeight: 102,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 7,
    gap: 2,
  },
  reviewArtRow: {
    height: 21,
  },
  reviewQuote: {
    fontSize: 10,
    lineHeight: 13,
  },
  reviewMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  reviewStars: {
    fontSize: 10,
    letterSpacing: 1,
  },
  reviewName: {
    fontSize: 9,
  },
  reviewRevealLabel: {
    fontSize: 8,
    letterSpacing: 0.3,
  },
  tickerBar: {
    marginHorizontal: 10,
    marginBottom: 8,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  tickerText: {
    fontSize: 10,
    textAlign: 'center',
  },
  attractBox: {
    padding: 14,
    gap: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  attractDelayPill: {
    alignSelf: 'flex-end',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  attractDelayText: {
    fontSize: 9,
  },
  attractLogoWrap: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    padding: 3,
  },
  attractLogo: {
    width: '100%',
    height: '100%',
    resizeMode: 'contain',
  },
  attractEyebrow: {
    fontSize: 9,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  attractHeadline: {
    fontSize: 14,
    textAlign: 'center',
  },
  attractSubtext: {
    fontSize: 10,
    textAlign: 'center',
    lineHeight: 13,
  },
  attractPrompt: {
    fontSize: 10,
    fontStyle: 'italic',
    textAlign: 'center',
    opacity: 0.85,
  },
  attractCta: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  attractCtaText: {
    fontSize: 10,
  },
  kioskBox: {
    padding: 12,
    gap: 10,
  },
  kioskHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  kioskLogo: {
    width: 28,
    height: 28,
    borderRadius: 6,
    backgroundColor: '#FFFFFF',
  },
  kioskTitleWrap: {
    flex: 1,
    gap: 2,
  },
  kioskTitle: {
    fontSize: 13,
  },
  kioskPrompt: {
    fontSize: 10,
    lineHeight: 13,
  },
  kioskFieldsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  kioskFieldChip: {
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  kioskFieldText: {
    fontSize: 10,
  },
  reviewInput: {
    minHeight: 58,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
    gap: 3,
  },
  reviewInputLabel: {
    fontSize: 9,
  },
  reviewInputText: {
    fontSize: 10,
    lineHeight: 13,
  },
  reviewCount: {
    fontSize: 8,
    textAlign: 'right',
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  ratingLabel: {
    fontSize: 9,
  },
  ratingStars: {
    flexDirection: 'row',
    gap: 2,
  },
  ratingStar: {
    fontSize: 15,
  },
  clearRating: {
    fontSize: 9,
  },
  sigPad: {
    height: 48,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  kioskFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  kioskBadges: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  statusText: {
    fontSize: 10,
  },
  submitPill: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  submitPillText: {
    fontSize: 11,
  },
  captionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  captionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  captionText: {
    fontSize: 11,
  },
});
