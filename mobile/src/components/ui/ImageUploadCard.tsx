import React, { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ImagePlus, Trash2 } from 'lucide-react-native';
import { useSnackbar } from '@/context/SnackbarContext';
import { FONTS, useAppTheme } from '@/context/ThemeContext';
import { compressImageToDataUrl } from '@/lib/image-compress';
import { M3Button } from './M3Button';

export function ImageUploadCard({
  kiosk,
  kind = 'logo',
  value,
  onChange,
}: {
  kiosk?: boolean;
  kind?: 'logo' | 'background';
  value: string | null;
  onChange: (dataUrl: string | null) => void;
}) {
  const { palette } = useAppTheme();
  const { show } = useSnackbar();
  const [processing, setProcessing] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const isLogo = kind === 'logo';
  const label = isLogo ? 'Logo' : 'Background';

  const handlePick = async () => {
    setProcessing(true);
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        show('Photo library permission is needed to select an image');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 1,
      });
      if (result.canceled || !result.assets?.[0]) {
        return;
      }

      const asset = result.assets[0];
      const encoded = await compressImageToDataUrl({
        uri: asset.uri,
        mimeType: asset.mimeType,
        width: asset.width,
        height: asset.height,
        fileSize: asset.fileSize,
      });
      onChange(encoded.dataUrl);
      const kb = Math.round(encoded.sizeBytes / 1024);
      setStatusNote(
        encoded.compressed
          ? `Auto-compressed to ${kb} KB (${encoded.mimeType.replace('image/', '').toUpperCase()})`
          : `Ready (${kb} KB)`
      );
      show(encoded.compressed ? `${label} compressed & ready (${kb} KB)` : `${label} selected`);
    } catch (error) {
      show(error instanceof Error ? error.message : `Could not process the ${kind} image`);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <View
      style={[
        styles.box,
        {
          borderColor: palette.outlineVariant,
          backgroundColor: palette.surfaceContainerLowest,
        },
      ]}
    >
      <View style={styles.topRow}>
        {value ? (
          <View style={styles.thumbFrame}>
            <Image source={{ uri: value }} style={styles.thumbImg} resizeMode="contain" />
          </View>
        ) : (
          <View style={[styles.placeholder, { backgroundColor: palette.surfaceContainer }]}>
            <ImagePlus size={24} color={palette.onSurfaceVariant} />
          </View>
        )}

        <View style={styles.textWrap}>
          <Text style={[styles.title, { color: palette.onSurface, fontFamily: FONTS.bodyBold }]}>
            {kiosk ? `Kiosk ${label}` : isLogo ? 'Event Logo (Optional)' : 'Background image'}
          </Text>
          <Text
            style={[
              styles.subtitle,
              { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
            ]}
          >
            {statusNote ??
              `Large photos auto-compress under 1.8 MB${!kiosk && isLogo ? ' — shown on Kiosk, Big Screen & posters' : ''}`}
          </Text>
        </View>
      </View>

      <View style={styles.actions}>
        <M3Button
          title={processing ? 'Optimizing…' : value ? 'Replace' : `Upload ${label}`}
          size="xs"
          variant="tonal"
          loading={processing}
          onPress={() => void handlePick()}
        />
        {value && (
          <M3Button
            title="Remove"
            size="xs"
            variant="outlined"
            disabled={processing}
            onPress={() => {
              onChange(null);
              setStatusNote(null);
            }}
            icon={<Trash2 size={13} color={palette.primary} />}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  thumbFrame: {
    width: 56,
    height: 56,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    padding: 4,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.1)',
    overflow: 'hidden',
  },
  thumbImg: {
    width: '100%',
    height: '100%',
  },
  placeholder: {
    width: 56,
    height: 56,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textWrap: {
    flex: 1,
    gap: 3,
  },
  title: {
    fontSize: 14,
  },
  subtitle: {
    fontSize: 12,
    lineHeight: 16,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
});
