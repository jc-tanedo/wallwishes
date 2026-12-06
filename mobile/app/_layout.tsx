import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import * as Linking from 'expo-linking';
import {
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
} from '@expo-google-fonts/plus-jakarta-sans';
import {
  Roboto_400Regular,
  Roboto_500Medium,
  Roboto_700Bold,
} from '@expo-google-fonts/roboto';
import { AppThemeProvider, FONTS, useAppTheme } from '@/context/ThemeContext';
import { SnackbarProvider, useSnackbar } from '@/context/SnackbarContext';
import { AppStateProvider, useAppState } from '@/context/AppStateContext';
import { parseAdminQrOrLink } from '@/lib/server-registry';

function RootLayoutContent({
  fontsReady,
}: {
  fontsReady: boolean;
}) {
  const { resolvedMode, palette } = useAppTheme();
  const { ready, pairWall } = useAppState();
  const { show } = useSnackbar();
  const router = useRouter();
  const [pendingDeepLink, setPendingDeepLink] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void Linking.getInitialURL()
      .then((url) => {
        if (active && url) {
          setPendingDeepLink(url);
        }
      })
      .catch(() => {});

    const subscription = Linking.addEventListener('url', (event) => {
      if (event.url) {
        setPendingDeepLink(event.url);
      }
    });

    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (!ready || !fontsReady || !pendingDeepLink) return;

    const rawUrl = pendingDeepLink.trim();
    setPendingDeepLink(null);

    if (!/^wallwishes:\/\//i.test(rawUrl)) return;
    const parsed = parseAdminQrOrLink(rawUrl);
    if (!parsed) return;

    let cancelled = false;
    void (async () => {
      try {
        const result = await pairWall({ rawInput: rawUrl });
        if (cancelled) return;
        router.push({
          pathname: '/walls/[sessionId]',
          params: {
            sessionId: result.session.id,
            serverUrl: result.serverUrl,
          },
        });
      } catch (error) {
        if (cancelled) return;
        show(error instanceof Error ? error.message : 'Could not open WallWishes link');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [fontsReady, pairWall, pendingDeepLink, ready, router, show]);

  if (!fontsReady || !ready) {
    return (
      <View style={[styles.loadingContainer, { backgroundColor: palette.surface }]}>
        <StatusBar style={resolvedMode === 'dark' ? 'light' : 'dark'} />
        <ActivityIndicator size="large" color={palette.primary} />
        <Text
          style={[
            styles.loadingText,
            {
              color: palette.onSurfaceVariant,
              fontFamily: fontsReady ? FONTS.bodyMedium : undefined,
            },
          ]}
        >
          Loading WallWishes…
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: palette.surface }]}>
      <StatusBar style={resolvedMode === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: palette.surface },
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="scan-qr" />
        <Stack.Screen name="walls/index" />
        <Stack.Screen name="walls/create" />
        <Stack.Screen name="walls/[sessionId]/index" />
        <Stack.Screen name="help" />
      </Stack>
    </View>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
    Roboto_400Regular,
    Roboto_500Medium,
    Roboto_700Bold,
  });

  const fontsReady = fontsLoaded || Boolean(fontError);

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <AppThemeProvider>
          <SnackbarProvider>
            <AppStateProvider>
              <RootLayoutContent fontsReady={fontsReady} />
            </AppStateProvider>
          </SnackbarProvider>
        </AppThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    padding: 24,
  },
  loadingText: {
    fontSize: 14,
  },
});
