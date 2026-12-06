import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { FONTS, useAppTheme } from '@/context/ThemeContext';

export type M3ButtonVariant = 'filled' | 'tonal' | 'outlined' | 'text' | 'danger';
export type M3ButtonSize = 'xs' | 'sm' | 'md';

export function M3Button({
  title,
  onPress,
  variant = 'filled',
  size = 'md',
  disabled = false,
  loading = false,
  icon,
  style,
  accessibilityLabel,
}: {
  title: string;
  onPress: () => void;
  variant?: M3ButtonVariant;
  size?: M3ButtonSize;
  disabled?: boolean;
  loading?: boolean;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const { palette } = useAppTheme();
  const isDisabled = disabled || loading;

  const colors = (() => {
    switch (variant) {
      case 'filled':
        return { bg: palette.primary, fg: palette.onPrimary, border: 'transparent' };
      case 'tonal':
        return {
          bg: palette.secondaryContainer,
          fg: palette.onSecondaryContainer,
          border: 'transparent',
        };
      case 'outlined':
        return {
          bg: 'transparent',
          fg: palette.primary,
          border: palette.outline,
        };
      case 'danger':
        return {
          bg: palette.errorContainer,
          fg: palette.onErrorContainer,
          border: 'transparent',
        };
      case 'text':
        return { bg: 'transparent', fg: palette.primary, border: 'transparent' };
    }
  })();

  const sizeMetrics =
    size === 'xs'
      ? { minHeight: 34, paddingHorizontal: 12, fontSize: 12 }
      : size === 'sm'
        ? { minHeight: 40, paddingHorizontal: 16, fontSize: 13 }
        : { minHeight: 48, paddingHorizontal: 20, fontSize: 14 };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        {
          minHeight: sizeMetrics.minHeight,
          paddingHorizontal: sizeMetrics.paddingHorizontal,
          backgroundColor: colors.bg,
          borderColor: colors.border,
          borderWidth: variant === 'outlined' ? 1 : 0,
          opacity: isDisabled ? 0.5 : pressed ? 0.82 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={colors.fg} />
      ) : (
        icon && <View style={styles.iconWrap}>{icon}</View>
      )}
      <Text
        numberOfLines={1}
        style={[
          styles.label,
          {
            color: colors.fg,
            fontSize: sizeMetrics.fontSize,
            fontFamily: FONTS.bodyBold,
          },
        ]}
      >
        {title}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  iconWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    letterSpacing: 0.2,
  },
});
