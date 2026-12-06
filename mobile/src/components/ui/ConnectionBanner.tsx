import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { RefreshCw, WifiOff } from 'lucide-react-native';
import type { ConnectionStatus } from '@wallwishes/live-session/runtime';
import { FONTS, useAppTheme } from '@/context/ThemeContext';
import { M3Button } from './M3Button';

export function ConnectionBanner({
  status,
  cachedAt,
  onRetry,
}: {
  status: ConnectionStatus;
  cachedAt?: string | null;
  onRetry: () => void;
}) {
  const { palette } = useAppTheme();

  if (status === 'live') return null;

  const isReconnecting = status === 'reconnecting';
  const title = isReconnecting
    ? 'Connection lost — showing cached wall'
    : 'Connecting to live event stream…';
  const subtitle = isReconnecting
    ? `Edits and moderation are paused until Wi-Fi returns${cachedAt ? ` (cached ${new Date(cachedAt).toLocaleTimeString()})` : ''}.`
    : 'Syncing latest session configuration and pledges.';

  return (
    <View
      style={[
        styles.banner,
        {
          backgroundColor: isReconnecting ? palette.errorContainer : palette.secondaryContainer,
          borderColor: isReconnecting ? palette.error : palette.outlineVariant,
        },
      ]}
    >
      <View style={styles.left}>
        <WifiOff
          size={18}
          color={isReconnecting ? palette.onErrorContainer : palette.onSecondaryContainer}
        />
        <View style={styles.textWrap}>
          <Text
            style={[
              styles.title,
              {
                color: isReconnecting ? palette.onErrorContainer : palette.onSecondaryContainer,
                fontFamily: FONTS.bodyBold,
              },
            ]}
          >
            {title}
          </Text>
          <Text
            style={[
              styles.subtitle,
              {
                color: isReconnecting ? palette.onErrorContainer : palette.onSecondaryContainer,
                fontFamily: FONTS.bodyRegular,
              },
            ]}
          >
            {subtitle}
          </Text>
        </View>
      </View>
      <M3Button
        title="Retry"
        size="xs"
        variant={isReconnecting ? 'filled' : 'tonal'}
        onPress={onRetry}
        icon={<RefreshCw size={12} color={isReconnecting ? palette.onPrimary : palette.onSecondaryContainer} />}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  left: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  textWrap: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 13,
  },
  subtitle: {
    fontSize: 11,
    lineHeight: 15,
  },
});
