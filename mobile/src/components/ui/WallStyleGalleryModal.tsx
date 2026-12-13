import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import { Check, Sparkles } from 'lucide-react-native';
import { WALL_STYLE_OPTIONS, getWallStyleOption, type WallStyle } from '@wallwishes/types';
import { FONTS, useAppTheme } from '@/context/ThemeContext';
import { M3Button } from './M3Button';
import { M3Dialog } from './M3Dialog';

export function WallStylePreviewSwatch({
  style,
  compact = false,
}: {
  style: WallStyle;
  compact?: boolean;
}) {
  const { palette } = useAppTheme();
  const option = getWallStyleOption(style);
  const colors =
    style === 'classic'
      ? {
          board: palette.surface,
          boardBorder: palette.outlineVariant,
          card: palette.surfaceContainerLowest,
          cardBorder: palette.outlineVariant,
          ink: palette.onSurface,
          accent: palette.primary,
        }
      : option.preview;

  const isPlaque = style === 'plaques';
  const isPeg = style === 'pegboard';
  const isCork = style === 'corkboard';
  const isGuestbook = style === 'guestbook';
  const isGala = style === 'gala';
  const isBlueprint = style === 'blueprint';

  return (
    <View
      style={[
        styles.swatchBox,
        compact ? styles.swatchCompact : styles.swatchFull,
        {
          backgroundColor: colors.board,
          borderColor: colors.boardBorder,
        },
      ]}
    >
      <Svg viewBox="0 0 120 75" width="100%" height="100%">
        {isBlueprint && (
          <>
            <Line x1="24" y1="0" x2="24" y2="75" stroke="#BFE2FF" strokeOpacity={0.22} strokeWidth={0.8} />
            <Line x1="60" y1="0" x2="60" y2="75" stroke="#BFE2FF" strokeOpacity={0.22} strokeWidth={0.8} />
            <Line x1="96" y1="0" x2="96" y2="75" stroke="#BFE2FF" strokeOpacity={0.22} strokeWidth={0.8} />
            <Line x1="0" y1="25" x2="120" y2="25" stroke="#BFE2FF" strokeOpacity={0.22} strokeWidth={0.8} />
            <Line x1="0" y1="50" x2="120" y2="50" stroke="#BFE2FF" strokeOpacity={0.22} strokeWidth={0.8} />
          </>
        )}
        {isPeg && (
          <>
            {[20, 60, 100].map((cx) =>
              [16, 38, 60].map((cy) => (
                <Circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={1.8} fill="#462A14" fillOpacity={0.55} />
              ))
            )}
          </>
        )}
        {isPlaque && (
          <Rect x="0" y="9" width="120" height="4" fill={colors.boardBorder} fillOpacity={0.35} />
        )}
        {isGala && (
          <Rect
            x="4"
            y="4"
            width="112"
            height="67"
            fill="none"
            stroke={colors.boardBorder}
            strokeOpacity={0.55}
            strokeWidth={1}
          />
        )}

        {[0, 1].map((idx) => {
          const x = idx === 0 ? 11 : 65;
          const y = 14;
          const w = 44;
          const h = 47;
          const cx = x + w / 2;
          const cardBg = isCork && idx === 1 ? '#81D6FA' : colors.card;
          const accent = isCork && idx === 1 ? '#168BB7' : colors.accent;

          return (
            <React.Fragment key={idx}>
              {isPlaque ? (
                <>
                  <Line x1={cx} y1="4" x2={cx} y2="17" stroke={accent} strokeWidth={1.8} />
                  <Path
                    d={`M ${cx} 14 L ${x + w} 22 V ${y + h} H ${x} V 22 Z`}
                    fill={cardBg}
                    stroke={colors.cardBorder}
                    strokeWidth={1.3}
                  />
                  <Circle cx={cx} cy="19" r={2} fill="#4F2F16" />
                </>
              ) : isPeg ? (
                <>
                  <Line x1={cx} y1="6" x2={cx} y2="17" stroke="#B99667" strokeWidth={1.6} />
                  <Path
                    d={`M ${x + 7} ${y} H ${x + w - 7} L ${x + w} ${y + 7} V ${y + h} H ${x} V ${y + 7} Z`}
                    fill={cardBg}
                    stroke={colors.cardBorder}
                    strokeWidth={1.2}
                  />
                  <Circle cx={cx} cy={y + 6} r={2.3} fill={accent} />
                </>
              ) : (
                <>
                  <Rect
                    x={x}
                    y={y}
                    width={w}
                    height={h}
                    rx={isGuestbook || isGala || isBlueprint ? 1.5 : 4}
                    fill={cardBg}
                    stroke={colors.cardBorder}
                    strokeWidth={1.2}
                  />
                  {isCork && <Circle cx={cx} cy={y + 5} r={2.6} fill={accent} />}
                  {isGuestbook && <Circle cx={x + w - 7} cy={y + h - 7} r={3.6} fill={accent} />}
                </>
              )}

              <Path
                d={`M ${x + 8} ${y + 27} Q ${x + 17} ${y + 15} ${x + 25} ${y + 25} T ${x + 36} ${y + 21}`}
                fill="none"
                stroke={colors.ink}
                strokeWidth={2.2}
                strokeLinecap="round"
              />
              {!compact && (
                <Line
                  x1={x + 11}
                  y1={y + 39}
                  x2={x + w - 11}
                  y2={y + 39}
                  stroke={colors.ink}
                  strokeOpacity={0.45}
                  strokeWidth={1.8}
                  strokeLinecap="round"
                />
              )}
            </React.Fragment>
          );
        })}
      </Svg>
    </View>
  );
}

export function WallStyleGalleryModal({
  open,
  value,
  onSelect,
  onClose,
}: {
  open: boolean;
  value: WallStyle;
  onSelect: (style: WallStyle) => void;
  onClose: () => void;
}) {
  const { palette } = useAppTheme();
  const [draftStyle, setDraftStyle] = useState<WallStyle>(value);

  useEffect(() => {
    if (open) {
      setDraftStyle(value);
    }
  }, [open, value]);

  const draftOption = getWallStyleOption(draftStyle);

  return (
    <M3Dialog
      open={open}
      title="Showcase Wall Style"
      onClose={onClose}
      actions={
        <>
          <M3Button title="Cancel" variant="text" onPress={onClose} />
          <M3Button
            title={`Apply ${draftOption.label}`}
            variant="filled"
            onPress={() => {
              onSelect(draftStyle);
              onClose();
            }}
          />
        </>
      }
    >
      <Text
        style={[
          styles.helperText,
          { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
        ]}
      >
        Pick a board surface and card style for Showcase and poster exports.
      </Text>

      <View style={styles.grid}>
        {WALL_STYLE_OPTIONS.map((opt) => {
          const isSelected = draftStyle === opt.value;
          return (
            <Pressable
              key={opt.value}
              onPress={() => setDraftStyle(opt.value)}
              accessibilityRole="radio"
              accessibilityState={{ selected: isSelected }}
              style={({ pressed }) => [
                styles.card,
                {
                  borderColor: isSelected ? palette.primary : palette.outlineVariant,
                  backgroundColor: isSelected
                    ? palette.secondaryContainer
                    : palette.surfaceContainerLowest,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <View style={styles.swatchWrap}>
                <WallStylePreviewSwatch style={opt.value} />
                {isSelected && (
                  <View style={[styles.checkBadge, { backgroundColor: palette.primary }]}>
                    <Check size={12} color={palette.onPrimary} />
                  </View>
                )}
              </View>

              <Text
                numberOfLines={1}
                style={[
                  styles.cardTitle,
                  {
                    color: isSelected ? palette.onSecondaryContainer : palette.onSurface,
                    fontFamily: FONTS.brandBold,
                  },
                ]}
              >
                {opt.label}
              </Text>

              <View
                style={[
                  styles.animPill,
                  { backgroundColor: palette.surfaceContainerHigh },
                ]}
              >
                <Sparkles size={10} color={palette.onSurfaceVariant} />
                <Text
                  numberOfLines={1}
                  style={[
                    styles.animText,
                    { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyMedium },
                  ]}
                >
                  {opt.animationLabel}
                </Text>
              </View>

              <Text
                numberOfLines={2}
                style={[
                  styles.cardDesc,
                  {
                    color: isSelected
                      ? palette.onSecondaryContainer
                      : palette.onSurfaceVariant,
                    fontFamily: FONTS.bodyRegular,
                  },
                ]}
              >
                {opt.description}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </M3Dialog>
  );
}

const styles = StyleSheet.create({
  swatchBox: {
    overflow: 'hidden',
  },
  swatchCompact: {
    width: 68,
    height: 44,
    borderRadius: 10,
    borderWidth: 1.5,
  },
  swatchFull: {
    width: '100%',
    aspectRatio: 1.55,
    borderRadius: 12,
    borderWidth: 2,
  },
  helperText: {
    fontSize: 12,
    lineHeight: 16,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
  },
  card: {
    width: '48.5%',
    borderRadius: 16,
    borderWidth: 1.5,
    padding: 8,
    gap: 6,
  },
  swatchWrap: {
    position: 'relative',
  },
  checkBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 20,
    height: 20,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    fontSize: 14,
  },
  animPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  animText: {
    fontSize: 10,
  },
  cardDesc: {
    fontSize: 11,
    lineHeight: 14,
  },
});
