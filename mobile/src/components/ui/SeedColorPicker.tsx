import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Check, Palette } from 'lucide-react-native';
import { SEED_COLOR_PRESETS } from '@wallwishes/types';
import { FONTS, useAppTheme } from '@/context/ThemeContext';
import { M3TextField } from './M3TextField';

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function SeedColorPicker({
  value,
  onChange,
  label,
}: {
  label?: string;
  value: string;
  onChange: (hex: string) => void;
}) {
  const { palette } = useAppTheme();
  const [customInput, setCustomInput] = useState(value.toUpperCase());

  useEffect(() => {
    setCustomInput(value.toUpperCase());
  }, [value]);

  const handleCustomChange = (raw: string) => {
    const cleaned = raw.trim().toUpperCase();
    const formatted = cleaned.startsWith('#') ? cleaned : `#${cleaned}`;
    setCustomInput(formatted);
    if (HEX_COLOR_RE.test(formatted)) {
      onChange(formatted);
    }
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.headingRow}>
        <Palette size={16} color={palette.primary} />
        <Text style={[styles.heading, { color: palette.onSurface, fontFamily: FONTS.bodyBold }]}>
          {label ?? 'Material 3 Expressive Seed Color'}
        </Text>
      </View>

      <View style={styles.presets}>
        {SEED_COLOR_PRESETS.map((preset) => {
          const active = value.toLowerCase() === preset.hex.toLowerCase();
          return (
            <Pressable
              key={preset.hex}
              onPress={() => onChange(preset.hex)}
              style={[
                styles.chip,
                {
                  borderColor: active ? palette.primary : palette.outlineVariant,
                  backgroundColor: active
                    ? palette.primaryContainer
                    : palette.surfaceContainerLowest,
                },
              ]}
            >
              <View style={[styles.swatch, { backgroundColor: preset.hex }]}>
                {active && <Check size={11} color="#FFFFFF" />}
              </View>
              <Text
                style={[
                  styles.chipLabel,
                  {
                    color: active ? palette.onPrimaryContainer : palette.onSurface,
                    fontFamily: active ? FONTS.bodyBold : FONTS.bodyMedium,
                  },
                ]}
              >
                {preset.name}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <M3TextField
        label={label ? 'Custom hex color' : 'Custom hex seed'}
        value={customInput}
        onChangeText={handleCustomChange}
        placeholder="#4A3B8C"
        maxLength={7}
        autoCapitalize="characters"
        autoCorrect={false}
        errorText={
          customInput && !HEX_COLOR_RE.test(customInput)
            ? 'Use a 6-digit hex color like #4A3B8C'
            : undefined
        }
        rightAccessory={
          <View
            style={[
              styles.previewDot,
              {
                backgroundColor: HEX_COLOR_RE.test(customInput) ? customInput : value,
                borderColor: palette.outlineVariant,
              },
            ]}
          />
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 10,
  },
  headingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  heading: {
    fontSize: 13,
  },
  presets: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  swatch: {
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipLabel: {
    fontSize: 12,
  },
  previewDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
  },
});
