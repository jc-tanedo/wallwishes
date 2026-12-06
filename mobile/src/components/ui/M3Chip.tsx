import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { FONTS, useAppTheme } from '@/context/ThemeContext';

export function M3Chip({
  label,
  selected = false,
  onPress,
  badge,
  icon,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  badge?: string | number;
  icon?: React.ReactNode;
}) {
  const { palette } = useAppTheme();

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected ? palette.secondaryContainer : palette.surfaceContainerLowest,
          borderColor: selected ? palette.primary : palette.outlineVariant,
          opacity: pressed && onPress ? 0.8 : 1,
        },
      ]}
    >
      {icon}
      <Text
        style={[
          styles.label,
          {
            color: selected ? palette.onSecondaryContainer : palette.onSurface,
            fontFamily: selected ? FONTS.bodyBold : FONTS.bodyMedium,
          },
        ]}
      >
        {label}
      </Text>
      {badge !== undefined && (
        <Text
          style={[
            styles.badge,
            {
              color: selected ? palette.primary : palette.onSurfaceVariant,
              fontFamily: FONTS.bodyBold,
            },
          ]}
        >
          {badge}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  label: {
    fontSize: 13,
  },
  badge: {
    fontSize: 12,
  },
});
