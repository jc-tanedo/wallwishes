import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  Download,
  FileArchive,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Monitor,
} from 'lucide-react-native';
import { countSessionPledges, type ThemeMode } from '@wallwishes/types';
import { M3Button } from '@/components/ui/M3Button';
import { M3Card } from '@/components/ui/M3Card';
import { M3SegmentedButtons } from '@/components/ui/M3SegmentedButtons';
import { FONTS, useAppTheme } from '@/context/ThemeContext';
import { useWallAdmin } from '@/context/WallAdminContext';

export function ExportsTab() {
  const { palette } = useAppTheme();
  const { session, pledges, exportFile } = useWallAdmin();

  const [downloadingFormat, setDownloadingFormat] = useState<string | null>(null);
  const [posterTheme, setPosterTheme] = useState<ThemeMode>(session?.default_theme ?? 'light');

  useEffect(() => {
    if (session?.default_theme) {
      setPosterTheme(session.default_theme);
    }
  }, [session?.default_theme]);

  if (!session) return null;

  const counts = countSessionPledges(pledges);
  const busy = downloadingFormat !== null;

  const handleExport = async (format: string, extra?: Record<string, string>) => {
    if (busy) return;
    setDownloadingFormat(format);
    try {
      await exportFile(format, extra);
    } finally {
      setDownloadingFormat(null);
    }
  };

  return (
    <View style={styles.root}>
      {/* Card 1: CSV Spreadsheet */}
      <M3Card style={styles.card}>
        <View style={styles.headerRow}>
          <FileText size={20} color={palette.primary} />
          <Text style={[styles.title, { color: palette.onSurface, fontFamily: FONTS.brandBold }]}>
            CSV Spreadsheet (.csv)
          </Text>
        </View>
        <Text
          style={[
            styles.desc,
            { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
          ]}
        >
          UTF-8 spreadsheet of all {counts.total} pledges including contact fields, status,
          timestamps, and inline SVG markup.
        </Text>
        <M3Button
          title={downloadingFormat === 'csv' ? 'Preparing CSV…' : 'Download CSV'}
          variant="tonal"
          loading={downloadingFormat === 'csv'}
          disabled={busy}
          onPress={() => void handleExport('csv')}
          icon={<Download size={16} color={palette.onSecondaryContainer} />}
        />
      </M3Card>

      {/* Card 2: Excel Workbook */}
      <M3Card style={styles.card}>
        <View style={styles.headerRow}>
          <FileSpreadsheet size={20} color={palette.primary} />
          <Text style={[styles.title, { color: palette.onSurface, fontFamily: FONTS.brandBold }]}>
            Excel Workbook (.xlsx)
          </Text>
        </View>
        <Text
          style={[
            styles.desc,
            { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
          ]}
        >
          Clean formatted Excel workbook with a styled header bar, frozen columns, and a Session
          Info summary tab.
        </Text>
        <View style={styles.buttonStack}>
          <M3Button
            title={downloadingFormat === 'xlsx' ? 'Building…' : 'Table Only (.xlsx)'}
            variant="outlined"
            loading={downloadingFormat === 'xlsx'}
            disabled={busy}
            onPress={() => void handleExport('xlsx')}
            icon={<Download size={16} color={palette.primary} />}
          />
          <M3Button
            title={
              downloadingFormat === 'xlsx-images'
                ? 'Rendering Signatures…'
                : 'With Embedded Signatures (.xlsx)'
            }
            variant="filled"
            loading={downloadingFormat === 'xlsx-images'}
            disabled={busy}
            onPress={() => void handleExport('xlsx-images')}
            icon={<ImageIcon size={16} color={palette.onPrimary} />}
          />
        </View>
      </M3Card>

      {/* Card 3: Complete Archive Bundle */}
      <M3Card style={styles.card}>
        <View style={styles.headerRow}>
          <FileArchive size={20} color={palette.primary} />
          <Text style={[styles.title, { color: palette.onSurface, fontFamily: FONTS.brandBold }]}>
            Complete Archive Bundle (.zip)
          </Text>
        </View>
        <Text
          style={[
            styles.desc,
            { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
          ]}
        >
          Everything in one download: CSV, Excel with embedded signatures, session-info.json, plus
          individual SVG and PNG files for every signature.
        </Text>
        <M3Button
          title={downloadingFormat === 'zip' ? 'Packaging ZIP…' : 'Download Full ZIP Bundle'}
          variant="filled"
          loading={downloadingFormat === 'zip'}
          disabled={busy}
          onPress={() => void handleExport('zip')}
          icon={<Download size={16} color={palette.onPrimary} />}
        />
      </M3Card>

      {/* Card 4: Pledge Wall Poster Snapshot */}
      <M3Card style={styles.card}>
        <View style={styles.headerRow}>
          <Monitor size={20} color={palette.primary} />
          <Text style={[styles.title, { color: palette.onSurface, fontFamily: FONTS.brandBold }]}>
            Pledge Wall Poster Snapshot
          </Text>
        </View>

        <M3SegmentedButtons
          value={posterTheme}
          onChange={setPosterTheme}
          options={[
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
          ]}
        />

        <Text
          style={[
            styles.desc,
            { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
          ]}
        >
          Print-ready showcase wall layout of all {counts.visible} visible pledges in your event
          colors.
        </Text>

        <View style={styles.buttonStack}>
          <M3Button
            title={downloadingFormat === 'poster-svg' ? 'Building…' : 'Poster SVG'}
            variant="tonal"
            loading={downloadingFormat === 'poster-svg'}
            disabled={busy}
            onPress={() => void handleExport('poster-svg', { theme: posterTheme })}
            icon={<Download size={16} color={palette.onSecondaryContainer} />}
          />
          <M3Button
            title={downloadingFormat === 'poster-png' ? 'Rendering 4K…' : 'Poster 4K PNG'}
            variant="tonal"
            loading={downloadingFormat === 'poster-png'}
            disabled={busy}
            onPress={() => void handleExport('poster-png', { theme: posterTheme })}
            icon={<Download size={16} color={palette.onSecondaryContainer} />}
          />
          <M3Button
            title={downloadingFormat === 'poster-pdf' ? 'Creating PDF…' : 'Poster PDF'}
            variant="filled"
            loading={downloadingFormat === 'poster-pdf'}
            disabled={busy}
            onPress={() => void handleExport('poster-pdf', { theme: posterTheme })}
            icon={<Download size={16} color={palette.onPrimary} />}
          />
        </View>
      </M3Card>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: 14,
  },
  card: {
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    flex: 1,
    fontSize: 17,
  },
  desc: {
    fontSize: 13,
    lineHeight: 19,
  },
  buttonStack: {
    gap: 8,
  },
});
