import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { FONTS, useAppTheme } from '@/context/ThemeContext';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

export function M3SegmentedButtons<T extends string>({
  options,
  value,
  onChange,
}: {
  options: ReadonlyArray<SegmentedOption<T>>;
  value: T;
  onChange: (next: T) => void;
}) {
  const { palette } = useAppTheme();

  return (
    <View
      style={[
        styles.group,
        {
          borderColor: palette.outlineVariant,
          backgroundColor: palette.surfaceContainerLowest,
        },
      ]}
    >
      {options.map((opt, idx) => {
        const active = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            onPress={() => onChange(opt.value)}
            style={[
              styles.item,
              idx > 0 && { borderLeftWidth: 1, borderLeftColor: palette.outlineVariant },
              active && { backgroundColor: palette.secondaryContainer },
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.label,
                {
                  color: active ? palette.onSecondaryContainer : palette.onSurface,
                  fontFamily: active ? FONTS.bodyBold : FONTS.bodyMedium,
                },
              ]}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    flexDirection: 'row',
    borderRadius: 999,
    borderWidth: 1,
    overflow: 'hidden',
  },
  item: {
    flex: 1,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  label: {
    fontSize: 13,
  },
});
