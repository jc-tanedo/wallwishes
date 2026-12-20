import React, { useEffect, useRef, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { Save } from 'lucide-react-native';
import {
  DEFAULT_SHOWCASE_BACKGROUND,
  getWallStyleOption,
  isVisiblePledge,
  type ShowcaseBackground,
} from '@wallwishes/types';
import { canFloat, classicSurface, wallInk } from '@wallwishes/branding';
import { ImageUploadCard } from '@/components/ui/ImageUploadCard';
import { M3Button } from '@/components/ui/M3Button';
import { M3Card } from '@/components/ui/M3Card';
import { M3SegmentedButtons } from '@/components/ui/M3SegmentedButtons';
import { M3SliderRow } from '@/components/ui/M3SliderRow';
import { SignatureSvg } from '@/components/ui/SignatureSvg';
import { FONTS, useAppTheme } from '@/context/ThemeContext';
import { useWallAdmin } from '@/context/WallAdminContext';

const ADJUSTMENTS = [
  { key: 'opacity', label: 'Opacity', min: 0, max: 100, unit: '%' },
  { key: 'x', label: 'Horizontal offset', min: -100, max: 100, unit: '%' },
  { key: 'y', label: 'Vertical offset', min: -100, max: 100, unit: '%' },
  { key: 'scale', label: 'Scale', min: 25, max: 300, unit: '%' },
  { key: 'rotation', label: 'Rotation', min: -180, max: 180, unit: '°' },
] as const;

export function BackgroundTab() {
  const { palette } = useAppTheme();
  const { session, pledges, savingSettings, saveSessionSettings } = useWallAdmin();

  const [draftBackground, setDraftBackground] = useState<ShowcaseBackground | null>(
    session?.showcase_background ? { ...session.showcase_background } : null
  );
  const [previewSize, setPreviewSize] = useState({ width: 0, height: 0 });

  const baselineSessionIdRef = useRef<string | null>(null);
  const dirtyRef = useRef(false);

  useEffect(() => {
    if (!session) return;
    if (baselineSessionIdRef.current !== session.id || !dirtyRef.current) {
      baselineSessionIdRef.current = session.id;
      dirtyRef.current = false;
      setDraftBackground(session.showcase_background ? { ...session.showcase_background } : null);
    }
  }, [session]);

  if (!session) return null;

  const colors = session.engagement_config;
  const themed = colors.wall_style && colors.wall_style !== 'classic' ? getWallStyleOption(colors.wall_style).preview : undefined;
  const floating = session.floating_signatures && canFloat(colors);
  const surface = themed ? colors.card_color ?? themed.card : classicSurface(colors, floating);
  const ink = wallInk(colors, floating) ?? themed?.ink;
  const previewPledges = pledges.filter(isVisiblePledge).slice(0, 6);
  const translateX = draftBackground ? (draftBackground.x / 100) * previewSize.width : 0;
  const translateY = draftBackground ? (draftBackground.y / 100) * previewSize.height : 0;

  const updateBackground = (next: ShowcaseBackground | null) => {
    dirtyRef.current = true;
    setDraftBackground(next);
  };

  const handleSave = async () => {
    const updated = await saveSessionSettings(
      { showcase_background: draftBackground },
      'Showcase background updated'
    );
    if (updated) {
      dirtyRef.current = false;
      setDraftBackground(updated.showcase_background ? { ...updated.showcase_background } : null);
    }
  };

  return (
    <View style={styles.root}>
      {/* Live 16:9 Wall Preview */}
      <M3Card style={styles.previewCard}>
        <View style={styles.previewHeaderRow}>
          <Text style={[styles.sectionTitle, { color: palette.onSurface, fontFamily: FONTS.brandBold }]}>
            Wall preview
          </Text>
          <Text
            style={[
              styles.aspectBadge,
              { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyMedium },
            ]}
          >
            16:9
          </Text>
        </View>

        <View
          onLayout={(event) => {
            const { width, height } = event.nativeEvent.layout;
            if (width !== previewSize.width || height !== previewSize.height) {
              setPreviewSize({ width, height });
            }
          }}
          style={[
            styles.previewStage,
            {
              backgroundColor: colors.board_color ?? themed?.board ?? palette.surface,
              borderColor: palette.outlineVariant,
            },
          ]}
        >
          {draftBackground ? (
            <View pointerEvents="none" style={StyleSheet.absoluteFill}>
              <Image
                source={{ uri: draftBackground.image_data_url }}
                resizeMode={draftBackground.fit}
                style={[
                  styles.bgImage,
                  {
                    opacity: draftBackground.opacity / 100,
                    transform: [
                      { translateX },
                      { translateY },
                      { rotate: `${draftBackground.rotation}deg` },
                      { scale: draftBackground.scale / 100 },
                    ],
                  },
                ]}
              />
            </View>
          ) : null}

          {session.show_showcase_header && (
            <View style={[styles.showcaseHeader, { backgroundColor: palette.primaryContainer }]}>
              {session.logo_data_url ? (
                <Image
                  source={{ uri: session.logo_data_url }}
                  resizeMode="contain"
                  style={styles.headerLogo}
                />
              ) : null}
              <Text
                numberOfLines={1}
                style={[
                  styles.headerTitle,
                  { color: palette.onPrimaryContainer, fontFamily: FONTS.brandBold },
                ]}
              >
                {session.title}
              </Text>
            </View>
          )}

          <View style={styles.previewGrid}>
            {previewPledges.length === 0 ? (
              <View style={styles.emptyPreview}>
                <Text
                  style={[
                    styles.emptyPreviewText,
                    { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyMedium },
                  ]}
                >
                  Visible pledges will appear here
                </Text>
              </View>
            ) : (
              previewPledges.map((pledge) => (
                <View
                  key={pledge.id}
                  style={[
                    styles.previewCell,
                    !floating && {
                      borderRadius: 10,
                      borderWidth: 1,
                      borderColor: colors.accent_color ?? themed?.cardBorder ?? palette.outlineVariant,
                      backgroundColor: surface ?? palette.surfaceContainerLowest,
                      padding: 4,
                    },
                  ]}
                >
                  {session.submission_type === 'textarea' ? (
                    <View
                      accessible
                      accessibilityLabel={`Review by ${pledge.name || 'anonymous'}${pledge.rating == null ? '' : `, ${pledge.rating} out of 5 stars`}${pledge.review_text ? `: ${pledge.review_text}` : ''}`}
                      style={styles.previewReview}
                    >
                      {pledge.rating != null ? (
                        <Text style={[styles.previewRating, { color: colors.accent_color ?? themed?.accent ?? palette.primary }]}>
                          {'★'.repeat(Math.max(0, Math.min(5, Math.round(pledge.rating))))} {pledge.rating}/5
                        </Text>
                      ) : null}
                      <Text numberOfLines={3} style={[styles.previewReviewText, { color: ink ?? palette.onSurface }]}>
                        {pledge.review_text || 'No written review'}
                      </Text>
                    </View>
                  ) : (
                    <View
                      style={[
                        styles.previewSigWrap,
                        !floating && {
                          borderRadius: 6,
                          backgroundColor: surface ?? '#FFFFFF',
                          paddingHorizontal: 4,
                        },
                      ]}
                    >
                      <SignatureSvg
                        strokeData={pledge.signature_strokes}
                        inkColor={ink ?? (floating ? palette.onSurface : '#111827')}
                      />
                    </View>
                  )}
                  {session.show_pledge_names && pledge.name ? (
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.previewName,
                        { color: ink ?? palette.onSurface, fontFamily: FONTS.bodyMedium },
                      ]}
                    >
                      {pledge.name}
                    </Text>
                  ) : null}
                </View>
              ))
            )}
          </View>
        </View>
      </M3Card>

      {/* Controls Card */}
      <M3Card style={styles.controlsCard}>
        <ImageUploadCard
          kind="background"
          value={draftBackground?.image_data_url ?? null}
          onChange={(image) =>
            updateBackground(
              image
                ? { ...DEFAULT_SHOWCASE_BACKGROUND, ...draftBackground, image_data_url: image }
                : null
            )
          }
        />

        {draftBackground && (
          <>
            <View style={styles.fitGroup}>
              <Text style={[styles.fitLabel, { color: palette.onSurface, fontFamily: FONTS.bodyBold }]}>
                Image fit
              </Text>
              <M3SegmentedButtons
                value={draftBackground.fit}
                onChange={(fit) => updateBackground({ ...draftBackground, fit })}
                options={[
                  { value: 'cover', label: 'Fill wall' },
                  { value: 'contain', label: 'Fit entire image' },
                ]}
              />
            </View>

            <View style={styles.sliders}>
              {ADJUSTMENTS.map(({ key, label, min, max, unit }) => (
                <M3SliderRow
                  key={key}
                  label={label}
                  value={draftBackground[key]}
                  min={min}
                  max={max}
                  unit={unit}
                  onChange={(nextVal) =>
                    updateBackground({
                      ...draftBackground,
                      [key]: nextVal,
                    })
                  }
                />
              ))}
            </View>
          </>
        )}

        <View style={styles.actions}>
          {draftBackground && (
            <M3Button
              title="Reset adjustments"
              variant="outlined"
              disabled={savingSettings}
              onPress={() =>
                updateBackground({
                  ...DEFAULT_SHOWCASE_BACKGROUND,
                  image_data_url: draftBackground.image_data_url,
                })
              }
            />
          )}
          <M3Button
            title={savingSettings ? 'Saving…' : 'Save Background'}
            variant="filled"
            loading={savingSettings}
            onPress={() => void handleSave()}
            icon={<Save size={16} color={palette.onPrimary} />}
            style={styles.saveBtn}
          />
        </View>
      </M3Card>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: 14,
  },
  previewCard: {
    gap: 12,
  },
  previewHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontSize: 17,
  },
  aspectBadge: {
    fontSize: 12,
  },
  previewStage: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
  },
  bgImage: {
    width: '100%',
    height: '100%',
  },
  showcaseHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  headerLogo: {
    width: 18,
    height: 18,
  },
  headerTitle: {
    flex: 1,
    fontSize: 11,
  },
  previewGrid: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignContent: 'stretch',
    padding: 8,
    gap: 6,
  },
  emptyPreview: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyPreviewText: {
    fontSize: 12,
  },
  previewCell: {
    width: '31.5%',
    height: '46%',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 3,
    gap: 2,
  },
  previewSigWrap: {
    flex: 1,
    width: '100%',
    overflow: 'hidden',
  },
  previewReview: {
    flex: 1,
    width: '100%',
    justifyContent: 'center',
    gap: 2,
  },
  previewRating: {
    fontSize: 9,
    fontWeight: '700',
  },
  previewReviewText: {
    fontSize: 9,
    lineHeight: 12,
  },
  previewName: {
    fontSize: 9,
    width: '100%',
    textAlign: 'center',
  },
  controlsCard: {
    gap: 14,
  },
  fitGroup: {
    gap: 8,
  },
  fitLabel: {
    fontSize: 14,
  },
  sliders: {
    gap: 12,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: 10,
  },
  saveBtn: {
    flexGrow: 1,
  },
});
