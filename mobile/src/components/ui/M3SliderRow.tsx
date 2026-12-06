import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Slider from '@react-native-community/slider';
import { FONTS, useAppTheme } from '@/context/ThemeContext';

export function M3SliderRow({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  helper,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  helper?: string;
  onChange: (next: number) => void;
}) {
  const { palette } = useAppTheme();

  return (
    <View style={styles.wrap}>
      <View style={styles.header}>
        <Text style={[styles.label, { color: palette.onSurface, fontFamily: FONTS.bodyBold }]}>
          {label}
        </Text>
        <Text style={[styles.value, { color: palette.primary, fontFamily: FONTS.bodyBold }]}>
          {Math.round(value)}
          {unit}
        </Text>
      </View>
      <Slider
        style={styles.slider}
        minimumValue={min}
        maximumValue={max}
        step={step}
        value={value}
        onValueChange={(val) => onChange(Math.round(val))}
        minimumTrackTintColor={palette.primary}
        maximumTrackTintColor={palette.surfaceContainerHighest}
        thumbTintColor={palette.primary}
      />
      {helper ? (
        <Text
          style={[
            styles.helper,
            { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
          ]}
        >
          {helper}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 2,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  label: {
    fontSize: 14,
  },
  value: {
    fontSize: 13,
  },
  slider: {
    width: '100%',
    height: 36,
  },
  helper: {
    fontSize: 12,
    lineHeight: 16,
  },
});
