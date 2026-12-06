import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Check, Copy, Download, Shield } from 'lucide-react-native';
import type { SessionAdmin, SessionPublic } from '@wallwishes/types';
import { useAppState } from '@/context/AppStateContext';
import { useSnackbar } from '@/context/SnackbarContext';
import { FONTS, useAppTheme } from '@/context/ThemeContext';
import { saveAndShareFile } from '@/lib/file-export';
import { M3Button } from './M3Button';
import { M3Card } from './M3Card';
import { M3Dialog } from './M3Dialog';
import { M3IconButton } from './M3IconButton';
import { QrCodeCard } from './QrCodeCard';

export function SessionAccessModal({
  open,
  session,
  adminToken,
  serverUrl,
  onClose,
  onOpenAdmin,
}: {
  open: boolean;
  session: SessionAdmin | SessionPublic | null;
  adminToken: string;
  serverUrl: string;
  onClose: () => void;
  onOpenAdmin: (sessionId: string) => void;
}) {
  const { palette } = useAppTheme();
  const { show } = useSnackbar();
  const { getApiClient } = useAppState();
  const [copiedId, setCopiedId] = useState(false);
  const [downloadingCard, setDownloadingCard] = useState(false);

  if (!session) return null;

  const cleanBase = serverUrl.replace(/\/+$/, '');
  const pledgeUrl = `${cleanBase}/s/${session.id}/pledge`;
  const showcaseUrl = `${cleanBase}/s/${session.id}/showcase`;
  const adminUrl = adminToken
    ? `${cleanBase}/s/${session.id}/admin?token=${encodeURIComponent(adminToken)}`
    : '';

  const handleCopyId = async () => {
    try {
      await Clipboard.setStringAsync(session.id);
      setCopiedId(true);
      show('Session ID copied');
      setTimeout(() => setCopiedId(false), 1800);
    } catch {
      show('Could not copy Session ID');
    }
  };

  const handleDownloadAccessCard = async () => {
    if (!adminToken) return;
    setDownloadingCard(true);
    try {
      const api = await getApiClient(cleanBase);
      const { blob, filename } = await api.organizer(session.id, adminToken).accessCard(cleanBase);
      await saveAndShareFile({
        data: blob,
        filename,
        mimeType: 'image/png',
        dialogTitle: 'Session Access Card (PNG)',
      });
    } catch (error) {
      show(error instanceof Error ? error.message : 'Could not download Session access card');
    } finally {
      setDownloadingCard(false);
    }
  };

  return (
    <M3Dialog
      open={open}
      title="Session Ready"
      onClose={onClose}
      actions={
        <>
          <M3Button title="Close" variant="text" onPress={onClose} />
          <M3Button
            title="Open Admin Console"
            variant="filled"
            onPress={() => {
              onClose();
              onOpenAdmin(session.id);
            }}
            icon={<Shield size={16} color={palette.onPrimary} />}
          />
        </>
      }
    >
      <View
        style={[
          styles.idBanner,
          { backgroundColor: palette.primaryContainer },
        ]}
      >
        <View>
          <Text
            style={[
              styles.idLabel,
              { color: palette.onPrimaryContainer, fontFamily: FONTS.bodyBold },
            ]}
          >
            SESSION ID
          </Text>
          <Text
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

      {adminToken ? (
        <M3Button
          title={downloadingCard ? 'Rendering Access Card…' : 'Save Access Card (PNG)'}
          variant="tonal"
          loading={downloadingCard}
          onPress={() => void handleDownloadAccessCard()}
          icon={<Download size={16} color={palette.onSecondaryContainer} />}
        />
      ) : null}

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
      {adminToken ? (
        <QrCodeCard
          title="Admin Console"
          description="Moderate pledges, configure the Wall, and export files"
          url={adminUrl}
          filename={`wallwishes-${session.id}-admin-qr.png`}
          badge="Private"
          accentWarning="Keep this link and QR private. They contain your Organizer Key."
        />
      ) : (
        <M3Card>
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
    </M3Dialog>
  );
}

const styles = StyleSheet.create({
  idBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  idLabel: {
    fontSize: 10,
    letterSpacing: 1,
    opacity: 0.85,
  },
  idValue: {
    fontSize: 22,
    letterSpacing: 2,
  },
  superTitle: {
    fontSize: 16,
    marginBottom: 4,
  },
  superDesc: {
    fontSize: 13,
    lineHeight: 18,
  },
});
