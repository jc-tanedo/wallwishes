import React from 'react';
import { Pressable, StyleSheet, Switch, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { FONTS, useAppTheme } from '@/context/ThemeContext';

export function M3SwitchRow({
  title,
  description,
  value,
  onValueChange,
  disabled = false,
  boxed = true,
  style,
}: {
  title: string;
  description?: string;
  value: boolean;
  onValueChange: (next: boolean) => void;
  disabled?: boolean;
  boxed?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { palette } = useAppTheme();

  return (
    <Pressable
      disabled={disabled}
      onPress={() => onValueChange(!value)}
      style={[
        styles.row,
        boxed && {
          borderRadius: 16,
          borderWidth: 1,
          borderColor: palette.outlineVariant,
          backgroundColor: palette.surfaceContainerLowest,
          padding: 14,
        },
        disabled && { opacity: 0.55 },
        style,
      ]}
    >
      <View style={styles.textWrap}>
        <Text
          style={[
            styles.title,
            { color: palette.onSurface, fontFamily: FONTS.bodyBold },
          ]}
        >
          {title}
        </Text>
        {description ? (
          <Text
            style={[
              styles.desc,
              { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
            ]}
          >
            {description}
          </Text>
        ) : null}
      </View>
      <Switch
        value={value}
        disabled={disabled}
        onValueChange={onValueChange}
        trackColor={{ false: palette.surfaceContainerHighest, true: palette.primary }}
        thumbColor={value ? palette.onPrimary : palette.outline}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  textWrap: {
    flex: 1,
    gap: 3,
  },
  title: {
    fontSize: 14,
  },
  desc: {
    fontSize: 12,
    lineHeight: 17,
  },
});
