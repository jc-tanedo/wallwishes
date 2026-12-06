import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FONTS, useAppTheme } from './ThemeContext';

interface SnackbarItem {
  id: number;
  message: string;
}

interface SnackbarContextValue {
  show: (message: string) => void;
}

const SnackbarContext = createContext<SnackbarContextValue | null>(null);

export function SnackbarProvider({ children }: { children: React.ReactNode }) {
  const { palette } = useAppTheme();
  const insets = useSafeAreaInsets();
  const [current, setCurrent] = useState<SnackbarItem | null>(null);
  const nextId = useRef(1);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const opacity = useRef(new Animated.Value(0)).current;

  const dismiss = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    Animated.timing(opacity, {
      toValue: 0,
      duration: 150,
      useNativeDriver: true,
    }).start(() => setCurrent(null));
  }, [opacity]);

  const show = useCallback(
    (message: string) => {
      if (!message) return;
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      const id = nextId.current++;
      setCurrent({ id, message });
      opacity.setValue(0);
      Animated.timing(opacity, {
        toValue: 1,
        duration: 180,
        useNativeDriver: true,
      }).start();
      timerRef.current = setTimeout(() => {
        dismiss();
      }, 3400);
    },
    [dismiss, opacity]
  );

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  return (
    <SnackbarContext.Provider value={{ show }}>
      <View style={styles.container}>
        {children}
        {current && (
          <Animated.View
            pointerEvents="box-none"
            style={[
              styles.overlay,
              { bottom: Math.max(insets.bottom, 12) + 12, opacity },
            ]}
          >
            <Pressable
              onPress={dismiss}
              style={[
                styles.snack,
                {
                  backgroundColor: palette.inverseSurface,
                  shadowColor: palette.shadow,
                },
              ]}
            >
              <Text
                style={[
                  styles.text,
                  { color: palette.inverseOnSurface, fontFamily: FONTS.bodyMedium },
                ]}
              >
                {current.message}
              </Text>
            </Pressable>
          </Animated.View>
        )}
      </View>
    </SnackbarContext.Provider>
  );
}

export function useSnackbar(): SnackbarContextValue {
  const ctx = useContext(SnackbarContext);
  if (!ctx) {
    throw new Error('useSnackbar must be used inside SnackbarProvider');
  }
  return ctx;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  overlay: {
    position: 'absolute',
    left: 16,
    right: 16,
    alignItems: 'center',
    zIndex: 999,
  },
  snack: {
    maxWidth: 520,
    width: '100%',
    borderRadius: 16,
    paddingHorizontal: 18,
    paddingVertical: 14,
    elevation: 6,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
  },
  text: {
    fontSize: 14,
    lineHeight: 20,
  },
});
