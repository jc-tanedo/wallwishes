import React, { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as WebBrowser from 'expo-web-browser';
import { Check, Copy, ExternalLink, Share2 } from 'lucide-react-native';
import QRCode from 'react-native-qrcode-svg';
import { useSnackbar } from '@/context/SnackbarContext';
import { FONTS, useAppTheme } from '@/context/ThemeContext';
import { saveAndShareFile } from '@/lib/file-export';
import { M3Button } from './M3Button';
import { M3Card } from './M3Card';
import { M3IconButton } from './M3IconButton';

function base64ToUint8Array(base64: string): Uint8Array {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const clean = base64.replace(/[\r\n\s=]+/g, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let offset = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const c0 = alphabet.indexOf(clean[i]);
    const c1 = alphabet.indexOf(clean[i + 1]);
    const c2 = i + 2 < clean.length ? alphabet.indexOf(clean[i + 2]) : 0;
    const c3 = i + 3 < clean.length ? alphabet.indexOf(clean[i + 3]) : 0;
    const triple = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
    out[offset++] = (triple >> 16) & 0xff;
    if (i + 2 < clean.length) out[offset++] = (triple >> 8) & 0xff;
    if (i + 3 < clean.length) out[offset++] = triple & 0xff;
  }
  return out;
}

export function QrCodeCard({
  title,
  description,
  url,
  filename,
  badge,
  accentWarning,
}: {
  title: string;
  description: string;
  url: string;
  filename: string;
  badge?: string;
  accentWarning?: string;
}) {
  const { palette } = useAppTheme();
  const { show } = useSnackbar();
  const [copied, setCopied] = useState(false);
  const [sharingQr, setSharingQr] = useState(false);
  const qrRef = useRef<{ toDataURL?: (cb: (data: string) => void) => void } | null>(null);

  const handleCopy = async () => {
    try {
      await Clipboard.setStringAsync(url);
      setCopied(true);
      show(`${title} link copied`);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      show('Unable to copy link');
    }
  };

  const handleShareQrPng = () => {
    const ref = qrRef.current;
    if (!ref?.toDataURL) {
      show('QR image not ready yet');
      return;
    }
    setSharingQr(true);
    ref.toDataURL((base64Data) => {
      void (async () => {
        try {
          const bytes = base64ToUint8Array(base64Data);
          await saveAndShareFile({
            data: bytes,
            filename,
            mimeType: 'image/png',
            dialogTitle: `${title} QR Code`,
          });
        } catch {
          show('Could not share QR PNG');
        } finally {
          setSharingQr(false);
        }
      })();
    });
  };

  const handleOpen = async () => {
    try {
      await WebBrowser.openBrowserAsync(url);
    } catch {
      show('Could not open browser');
    }
  };

  return (
    <M3Card style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.titleWrap}>
          <Text style={[styles.title, { color: palette.onSurface, fontFamily: FONTS.brandBold }]}>
            {title}
          </Text>
          <Text
            style={[
              styles.desc,
              { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
            ]}
          >
            {description}
          </Text>
        </View>
        {badge ? (
          <View style={[styles.badge, { backgroundColor: palette.secondaryContainer }]}>
            <Text
              style={[
                styles.badgeText,
                { color: palette.onSecondaryContainer, fontFamily: FONTS.bodyBold },
              ]}
            >
              {badge}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.qrFrame}>
        <QRCode
          value={url}
          size={148}
          color="#111827"
          backgroundColor="#FFFFFF"
          ecl="M"
          getRef={(c) => {
            qrRef.current = c;
          }}
        />
      </View>

      {accentWarning ? (
        <View style={[styles.warningBox, { backgroundColor: palette.errorContainer }]}>
          <Text
            style={[
              styles.warningText,
              { color: palette.onErrorContainer, fontFamily: FONTS.bodyMedium },
            ]}
          >
            {accentWarning}
          </Text>
        </View>
      ) : null}

      <View style={[styles.urlBox, { backgroundColor: palette.surfaceContainer }]}>
        <Text
          selectable
          style={[
            styles.urlText,
            { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
          ]}
        >
          {url}
        </Text>
      </View>

      <View style={styles.actions}>
        <View style={styles.leftActions}>
          <M3Button
            title={copied ? 'Copied' : 'Copy'}
            size="xs"
            variant="tonal"
            onPress={() => void handleCopy()}
            icon={
              copied ? (
                <Check size={13} color={palette.onSecondaryContainer} />
              ) : (
                <Copy size={13} color={palette.onSecondaryContainer} />
              )
            }
          />
          <M3Button
            title={sharingQr ? 'Preparing…' : 'QR PNG'}
            size="xs"
            variant="outlined"
            loading={sharingQr}
            onPress={handleShareQrPng}
            icon={<Share2 size={13} color={palette.primary} />}
          />
        </View>
        <M3IconButton
          accessibilityLabel={`Open ${title}`}
          onPress={() => void handleOpen()}
          icon={<ExternalLink size={18} color={palette.primary} />}
        />
      </View>
    </M3Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  titleWrap: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 16,
  },
  desc: {
    fontSize: 12,
    lineHeight: 16,
  },
  badge: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeText: {
    fontSize: 11,
  },
  qrFrame: {
    alignSelf: 'center',
    backgroundColor: '#FFFFFF',
    padding: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.08)',
  },
  warningBox: {
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  warningText: {
    fontSize: 12,
    lineHeight: 16,
  },
  urlBox: {
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  urlText: {
    fontSize: 11,
    lineHeight: 16,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  leftActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
});
