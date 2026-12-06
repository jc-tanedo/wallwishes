import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as WebBrowser from 'expo-web-browser';
import { Check, Copy, Download, Monitor, PenTool } from 'lucide-react-native';
import { M3Button } from '@/components/ui/M3Button';
import { M3Card } from '@/components/ui/M3Card';
import { M3IconButton } from '@/components/ui/M3IconButton';
import { QrCodeCard } from '@/components/ui/QrCodeCard';
import { useSnackbar } from '@/context/SnackbarContext';
import { FONTS, useAppTheme } from '@/context/ThemeContext';
import { useWallAdmin } from '@/context/WallAdminContext';

export function ShareTab() {
  const { palette } = useAppTheme();
  const { show } = useSnackbar();
  const { session, serverUrl, organizerKey, downloadAccessCard } = useWallAdmin();

  const [copiedId, setCopiedId] = useState(false);
  const [downloadingCard, setDownloadingCard] = useState(false);

  if (!session) return null;

  const cleanBase = serverUrl.replace(/\/+$/, '');
  const pledgeUrl = `${cleanBase}/s/${session.id}/pledge`;
  const showcaseUrl = `${cleanBase}/s/${session.id}/showcase`;
  const adminUrl = organizerKey
    ? `${cleanBase}/s/${session.id}/admin?token=${encodeURIComponent(organizerKey)}`
    : '';

  const handleCopyId = async () => {
    try {
      await Clipboard.setStringAsync(session.id);
      setCopiedId(true);
      show('Session ID copied');
      setTimeout(() => setCopiedId(false), 1800);
    } catch {
      show('Failed to copy Session ID');
    }
  };

  const handleDownloadCard = async () => {
    if (downloadingCard) return;
    setDownloadingCard(true);
    try {
      await downloadAccessCard();
    } finally {
      setDownloadingCard(false);
    }
  };

  const openUrl = async (url: string) => {
    try {
      await WebBrowser.openBrowserAsync(url);
    } catch {
      show('Could not open browser');
    }
  };

  return (
    <View style={styles.root}>
      {/* Session ID Banner */}
      <View style={[styles.idBanner, { backgroundColor: palette.primaryContainer }]}>
        <View style={styles.idMeta}>
          <Text
            style={[
              styles.idLabel,
              { color: palette.onPrimaryContainer, fontFamily: FONTS.bodyBold },
            ]}
          >
            SESSION ID
          </Text>
          <Text
            selectable
            style={[
              styles.idValue,
              { color: palette.onPrimaryContainer, fontFamily: FONTS.brandExtraBold },
            ]}
          >
            {session.id}
          </Text>
        </View>
        <M3IconButton
          accessibilityLabel="Copy Session ID"
          variant="filled"
          onPress={() => void handleCopyId()}
          icon={
            copiedId ? (
              <Check size={16} color={palette.onPrimary} />
            ) : (
              <Copy size={16} color={palette.onPrimary} />
            )
          }
        />
      </View>

      {organizerKey ? (
        <M3Button
          title={downloadingCard ? 'Rendering Access Card…' : 'Save Access Card (PNG)'}
          variant="tonal"
          loading={downloadingCard}
          onPress={() => void handleDownloadCard()}
          icon={<Download size={16} color={palette.onSecondaryContainer} />}
        />
      ) : null}

      {/* Quick-Launch Browser Buttons */}
      <View style={styles.launchRow}>
        <M3Button
          title="Open Pledge Kiosk"
          variant="filled"
          style={styles.launchButton}
          onPress={() => void openUrl(pledgeUrl)}
          icon={<PenTool size={15} color={palette.onPrimary} />}
        />
        <M3Button
          title="Open Big Screen"
          variant="tonal"
          style={styles.launchButton}
          onPress={() => void openUrl(showcaseUrl)}
          icon={<Monitor size={15} color={palette.onSecondaryContainer} />}
        />
      </View>

      {/* QR Code Cards */}
      <QrCodeCard
        title="Pledge Kiosk"
        description="Open on touch kiosks or share with attendees"
        url={pledgeUrl}
        filename={`wallwishes-${session.id}-kiosk-qr.png`}
        badge="Public"
      />

      <QrCodeCard
        title="Big Screen Showcase"
        description="Open fullscreen on the event LED wall or projector"
        url={showcaseUrl}
        filename={`wallwishes-${session.id}-showcase-qr.png`}
        badge="Public"
      />

      {organizerKey ? (
        <QrCodeCard
          title="Admin Console"
          description="Moderate pledges, configure the Wall, and export files"
          url={adminUrl}
          filename={`wallwishes-${session.id}-admin-qr.png`}
          badge="Private"
          accentWarning="Keep this link and QR private. They contain your Organizer Key."
        />
      ) : (
        <M3Card style={styles.superCard}>
          <Text style={[styles.superTitle, { color: palette.onSurface, fontFamily: FONTS.brandBold }]}>
            Super-Admin Direct Access
          </Text>
          <Text
            style={[
              styles.superDesc,
              { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
            ]}
          >
            To create a shareable Organizer Key, use Reset admin key from the Walls hub.
          </Text>
        </M3Card>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: 14,
  },
  idBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 20,
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  idMeta: {
    gap: 2,
  },
  idLabel: {
    fontSize: 10,
    letterSpacing: 1,
    opacity: 0.85,
  },
  idValue: {
    fontSize: 24,
    letterSpacing: 2,
  },
  launchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  launchButton: {
    flex: 1,
    minWidth: 150,
  },
  superCard: {
    gap: 6,
  },
  superTitle: {
    fontSize: 16,
  },
  superDesc: {
    fontSize: 13,
    lineHeight: 19,
  },
});
