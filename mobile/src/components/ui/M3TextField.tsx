import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  type KeyboardTypeOptions,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { FONTS, useAppTheme } from '@/context/ThemeContext';

export function M3TextField({
  label,
  value,
  onChangeText,
  placeholder,
  supportingText,
  errorText,
  multiline = false,
  numberOfLines = 1,
  maxLength,
  secureTextEntry = false,
  keyboardType,
  autoCapitalize = 'sentences',
  autoCorrect = true,
  editable = true,
  rightAccessory,
  style,
  accessibilityLabel,
}: {
  label?: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  supportingText?: string;
  errorText?: string;
  multiline?: boolean;
  numberOfLines?: number;
  maxLength?: number;
  secureTextEntry?: boolean;
  keyboardType?: KeyboardTypeOptions;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  autoCorrect?: boolean;
  editable?: boolean;
  rightAccessory?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const { palette } = useAppTheme();
  const [focused, setFocused] = useState(false);

  const borderColor = errorText
    ? palette.error
    : focused
      ? palette.primary
      : palette.outlineVariant;

  return (
    <View style={[styles.wrap, style]}>
      {label ? (
        <Text
          style={[
            styles.label,
            {
              color: errorText ? palette.error : palette.onSurface,
              fontFamily: FONTS.bodyBold,
            },
          ]}
        >
          {label}
        </Text>
      ) : null}
      <View
        style={[
          styles.inputBox,
          {
            backgroundColor: editable ? palette.surfaceContainerLowest : palette.surfaceContainer,
            borderColor,
            borderWidth: focused || errorText ? 1.5 : 1,
            opacity: editable ? 1 : 0.65,
          },
        ]}
      >
        <TextInput
          accessibilityLabel={accessibilityLabel ?? label ?? placeholder}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={palette.onSurfaceVariant}
          multiline={multiline}
          numberOfLines={multiline ? Math.max(2, numberOfLines) : 1}
          maxLength={maxLength}
          secureTextEntry={secureTextEntry}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          autoCorrect={autoCorrect}
          editable={editable}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          textAlignVertical={multiline ? 'top' : 'center'}
          style={[
            styles.input,
            multiline && styles.multilineInput,
            {
              color: palette.onSurface,
              fontFamily: FONTS.bodyRegular,
            },
          ]}
        />
        {rightAccessory && <View style={styles.accessory}>{rightAccessory}</View>}
      </View>
      {errorText ? (
        <Text style={[styles.helper, { color: palette.error, fontFamily: FONTS.bodyMedium }]}>
          {errorText}
        </Text>
      ) : supportingText ? (
        <Text
          style={[
            styles.helper,
            { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
          ]}
        >
          {supportingText}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 6,
  },
  label: {
    fontSize: 13,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    paddingHorizontal: 14,
    minHeight: 48,
  },
  input: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 11,
  },
  multilineInput: {
    minHeight: 76,
    paddingTop: 12,
    paddingBottom: 12,
  },
  accessory: {
    marginLeft: 6,
  },
  helper: {
    fontSize: 12,
    lineHeight: 16,
  },
});
