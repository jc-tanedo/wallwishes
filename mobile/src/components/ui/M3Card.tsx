import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useAppTheme } from '@/context/ThemeContext';

export type M3CardVariant = 'outlined' | 'filled' | 'elevated';

export function M3Card({
  children,
  variant = 'outlined',
  style,
}: {
  children: React.ReactNode;
  variant?: M3CardVariant;
  style?: StyleProp<ViewStyle>;
}) {
  const { palette } = useAppTheme();

  const variantStyle: ViewStyle =
    variant === 'filled'
      ? { backgroundColor: palette.surfaceContainerHigh }
      : variant === 'elevated'
        ? {
            backgroundColor: palette.surfaceContainerLow,
            shadowColor: palette.shadow,
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.14,
            shadowRadius: 8,
            elevation: 2,
          }
        : {
            backgroundColor: palette.surfaceContainerLow,
            borderWidth: 1,
            borderColor: palette.outlineVariant,
          };

  return <View style={[styles.card, variantStyle, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 24,
    padding: 18,
  },
});
