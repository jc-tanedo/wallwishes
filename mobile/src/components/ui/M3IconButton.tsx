import React from 'react';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { useAppTheme } from '@/context/ThemeContext';

export type M3IconButtonVariant = 'standard' | 'filled' | 'tonal' | 'outlined' | 'danger';

export function M3IconButton({
  icon,
  onPress,
  accessibilityLabel,
  variant = 'standard',
  size = 40,
  disabled = false,
  style,
}: {
  icon: React.ReactNode;
  onPress: () => void;
  accessibilityLabel: string;
  variant?: M3IconButtonVariant;
  size?: number;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { palette } = useAppTheme();

  const bg =
    variant === 'filled'
      ? palette.primary
      : variant === 'tonal'
        ? palette.secondaryContainer
        : variant === 'danger'
          ? palette.errorContainer
          : 'transparent';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [
        styles.button,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: bg,
          borderWidth: variant === 'outlined' ? 1 : 0,
          borderColor: palette.outlineVariant,
          opacity: disabled ? 0.45 : pressed ? 0.78 : 1,
        },
        style,
      ]}
    >
      {icon}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
