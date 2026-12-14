import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Archive, ArchiveRestore, Save, Shield, Sparkles, Trash2 } from 'lucide-react-native';
import { dirtySessionSettings } from '@wallwishes/session-config';
import {
  DEFAULT_ENGAGEMENT_CONFIG,
  DEFAULT_KIOSK_CONFIG,
  engagementConfigSchema,
  kioskConfigSchema,
  normalizeFieldsConfig,
  type EngagementConfig,
  type FieldsConfig,
  type KioskConfig,
  type SessionAdmin,
  type ThemeMode,
} from '@wallwishes/types';
import { M3Button } from '@/components/ui/M3Button';
import { M3Card } from '@/components/ui/M3Card';
import { M3Dialog } from '@/components/ui/M3Dialog';
import {
  SessionBrandingSection,
  SessionEngagementSection,
  SessionIntakeSection,
  SessionLayoutTimingSection,
  SessionSafetySection,
} from '@/components/ui/SessionSettingsSections';
import { useSnackbar } from '@/context/SnackbarContext';
import { FONTS, useAppTheme } from '@/context/ThemeContext';
import { useWallAdmin } from '@/context/WallAdminContext';

export function SettingsTab() {
  const { palette, setSeedColor } = useAppTheme();
  const { show } = useSnackbar();
  const { session, pledges, savingSettings, saveSessionSettings, deleteSession } = useWallAdmin();

  const [draftTitle, setDraftTitle] = useState('');
  const [draftSubtitle, setDraftSubtitle] = useState('');
  const [draftStatement, setDraftStatement] = useState('');
  const [draftLogo, setDraftLogo] = useState<string | null>(null);
  const [draftSeedColor, setDraftSeedColor] = useState('#4A3B8C');
  const [draftDefaultTheme, setDraftDefaultTheme] = useState<ThemeMode>('light');
  const [draftResetSeconds, setDraftResetSeconds] = useState(5);
  const [draftCols, setDraftCols] = useState(5);
  const [draftRows, setDraftRows] = useState(3);
  const [draftPageInterval, setDraftPageInterval] = useState(10);
  const [draftSpotlightSeconds, setDraftSpotlightSeconds] = useState(5);
  const [draftFloatingSignatures, setDraftFloatingSignatures] = useState(true);
  const [draftShowShowcaseHeader, setDraftShowShowcaseHeader] = useState(false);
  const [draftShowPledgeNames, setDraftShowPledgeNames] = useState(true);
  const [draftRequireModeration, setDraftRequireModeration] = useState(false);
  const [draftKioskConfig, setDraftKioskConfig] = useState<KioskConfig>(DEFAULT_KIOSK_CONFIG);
  const [draftEngagementConfig, setDraftEngagementConfig] =
    useState<EngagementConfig>(DEFAULT_ENGAGEMENT_CONFIG);
  const [draftFields, setDraftFields] = useState<FieldsConfig | null>(null);

  const [deleteSessionOpen, setDeleteSessionOpen] = useState(false);
  const [deletingSession, setDeletingSession] = useState(false);

  const settingsBaseline = useRef<SessionAdmin | null>(null);
  const dirtyRef = useRef(false);
  const latestSavedSeedColorRef = useRef<string | null>(null);
  latestSavedSeedColorRef.current = session?.seed_color ?? null;

  const syncDraftFromSession = useCallback((s: SessionAdmin) => {
    settingsBaseline.current = s;
    dirtyRef.current = false;
    setDraftTitle(s.title);
    setDraftSubtitle(s.subtitle);
    setDraftStatement(s.pledge_statement);
    setDraftLogo(s.logo_data_url);
    setDraftSeedColor(s.seed_color);
    setDraftDefaultTheme(s.default_theme);
    setDraftResetSeconds(s.kiosk_reset_seconds);
    setDraftCols(s.grid_columns);
    setDraftRows(s.grid_rows);
    setDraftPageInterval(s.page_interval_seconds);
    setDraftSpotlightSeconds(s.spotlight_seconds);
    setDraftFloatingSignatures(s.floating_signatures);
    setDraftShowShowcaseHeader(s.show_showcase_header);
    setDraftShowPledgeNames(s.show_pledge_names);
    setDraftRequireModeration(s.require_moderation);
    setDraftKioskConfig(s.kiosk_config ?? DEFAULT_KIOSK_CONFIG);
    setDraftEngagementConfig(s.engagement_config ?? DEFAULT_ENGAGEMENT_CONFIG);
    setDraftFields(normalizeFieldsConfig(s.fields_config));
  }, []);

  useEffect(() => {
    if (!session) return;
    if (
      !settingsBaseline.current ||
      settingsBaseline.current.id !== session.id ||
      !dirtyRef.current
    ) {
      syncDraftFromSession(session);
    }
  }, [session, syncDraftFromSession]);

  useEffect(() => {
    return () => {
      if (latestSavedSeedColorRef.current) {
        setSeedColor(latestSavedSeedColorRef.current);
      }
    };
  }, [setSeedColor]);

  if (!session || !draftFields) return null;

  const updateFieldConfig = (
    key: keyof FieldsConfig,
    patch: Partial<FieldsConfig[keyof FieldsConfig]>
  ) => {
    dirtyRef.current = true;
    setDraftFields((prev) =>
      prev
        ? {
            ...prev,
            [key]: { ...prev[key], ...patch },
          }
        : prev
    );
  };

  const withDirty = <T,>(setter: React.Dispatch<React.SetStateAction<T>>) => {
    return (value: React.SetStateAction<T>) => {
      dirtyRef.current = true;
      setter(value);
    };
  };

  const handleSaveSettings = async () => {
    if (!draftTitle.trim() || !draftFields) {
      show('Event title is required');
      return;
    }

    const parsedKiosk = kioskConfigSchema.safeParse(draftKioskConfig);
    if (!parsedKiosk.success) {
      show(parsedKiosk.error.issues[0]?.message || 'Invalid kiosk safety configuration');
      return;
    }

    const parsedEngagement = engagementConfigSchema.safeParse(draftEngagementConfig);
    if (!parsedEngagement.success) {
      show(parsedEngagement.error.issues[0]?.message || 'Invalid engagement configuration');
      return;
    }

    if (!settingsBaseline.current) return;
    const patch = dirtySessionSettings(settingsBaseline.current, {
      title: draftTitle.trim(),
      subtitle: draftSubtitle.trim(),
      pledge_statement: draftStatement.trim(),
      logo_data_url: draftLogo,
      seed_color: draftSeedColor,
      default_theme: draftDefaultTheme,
      kiosk_reset_seconds: draftResetSeconds,
      grid_columns: draftCols,
      grid_rows: draftRows,
      page_interval_seconds: draftPageInterval,
      spotlight_seconds: draftSpotlightSeconds,
      floating_signatures: draftFloatingSignatures,
      show_showcase_header: draftShowShowcaseHeader,
      show_pledge_names: draftShowPledgeNames,
      require_moderation: draftRequireModeration,
      kiosk_config: parsedKiosk.data,
      engagement_config: parsedEngagement.data,
      fields_config: draftFields,
    });

    if (Object.keys(patch).length === 0) {
      show('No changes to save');
      return;
    }

    const updated = await saveSessionSettings(
      patch,
      'Settings saved & pushed live to connected screens'
    );
    if (updated) {
      syncDraftFromSession(updated);
    }
  };

  const handleConfirmDeleteSession = async () => {
    if (deletingSession) return;
    setDeletingSession(true);
    try {
      const deleted = await deleteSession();
      if (deleted) {
        setDeleteSessionOpen(false);
      }
    } finally {
      setDeletingSession(false);
    }
  };

  return (
    <View style={styles.root}>
      {/* Card 1: Branding & Theme */}
      <M3Card style={styles.card}>
        <Text style={[styles.sectionTitle, { color: palette.onSurface, fontFamily: FONTS.brandBold }]}>
          Branding & Theme
        </Text>
        <SessionBrandingSection
          title={draftTitle}
          subtitle={draftSubtitle}
          statement={draftStatement}
          logoDataUrl={draftLogo}
          seedColor={draftSeedColor}
          defaultTheme={draftDefaultTheme}
          setTitle={withDirty(setDraftTitle)}
          setSubtitle={withDirty(setDraftSubtitle)}
          setStatement={withDirty(setDraftStatement)}
          setLogoDataUrl={withDirty(setDraftLogo)}
          setSeedColor={(hex) => {
            dirtyRef.current = true;
            setDraftSeedColor(hex);
            setSeedColor(hex);
          }}
          setDefaultTheme={withDirty(setDraftDefaultTheme)}
          optional={false}
        />
      </M3Card>

      {/* Card 2: Showcase Layout & Kiosk Timing */}
      <M3Card style={styles.card}>
        <Text style={[styles.sectionTitle, { color: palette.onSurface, fontFamily: FONTS.brandBold }]}>
          Showcase Layout & Kiosk Timing
        </Text>
        <SessionLayoutTimingSection
          floatingSignatures={draftFloatingSignatures}
          showShowcaseHeader={draftShowShowcaseHeader}
          showPledgeNames={draftShowPledgeNames}
          gridColumns={draftCols}
          gridRows={draftRows}
          pageIntervalSeconds={draftPageInterval}
          spotlightSeconds={draftSpotlightSeconds}
          kioskResetSeconds={draftResetSeconds}
          setFloatingSignatures={withDirty(setDraftFloatingSignatures)}
          setShowShowcaseHeader={withDirty(setDraftShowShowcaseHeader)}
          setShowPledgeNames={withDirty(setDraftShowPledgeNames)}
          setGridColumns={withDirty(setDraftCols)}
          setGridRows={withDirty(setDraftRows)}
          setPageIntervalSeconds={withDirty(setDraftPageInterval)}
          setSpotlightSeconds={withDirty(setDraftSpotlightSeconds)}
          setKioskResetSeconds={withDirty(setDraftResetSeconds)}
        />
      </M3Card>

      {/* Card 3: Live Event Safety & Kiosk Lock */}
      <M3Card style={styles.card}>
        <View style={styles.iconHeading}>
          <Shield size={18} color={palette.primary} />
          <Text style={[styles.sectionTitle, { color: palette.onSurface, fontFamily: FONTS.brandBold }]}>
            Live Event Safety & Kiosk Lock
          </Text>
        </View>
        <SessionSafetySection
          kioskConfig={draftKioskConfig}
          setKioskConfig={withDirty(setDraftKioskConfig)}
          requireModeration={draftRequireModeration}
          setRequireModeration={withDirty(setDraftRequireModeration)}
          customAttractText={true}
        />
      </M3Card>

      {/* Card 4: Attendee Engagement & Shareability */}
      <M3Card style={styles.card}>
        <View style={styles.iconHeading}>
          <Sparkles size={18} color={palette.primary} />
          <Text style={[styles.sectionTitle, { color: palette.onSurface, fontFamily: FONTS.brandBold }]}>
            Attendee Engagement & Shareability
          </Text>
        </View>
        <SessionEngagementSection
          engagementConfig={draftEngagementConfig}
          setEngagementConfig={withDirty(setDraftEngagementConfig)}
          showLayout={true}
        />
      </M3Card>

      {/* Card 5: Intake Form Fields */}
      <M3Card style={styles.card}>
        <Text style={[styles.sectionTitle, { color: palette.onSurface, fontFamily: FONTS.brandBold }]}>
          Intake Form Fields
        </Text>
        <SessionIntakeSection fields={draftFields} onChange={updateFieldConfig} compact={false} />
      </M3Card>

      {/* Card 6: Session status */}
      <M3Card style={styles.card}>
        <Text style={[styles.sectionTitle, { color: palette.onSurface, fontFamily: FONTS.brandBold }]}>
          Session status
        </Text>
        <Text
          style={[
            styles.statusDesc,
            { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
          ]}
        >
          {session.archived_at
            ? 'Archived. The showcase is available and the kiosk is closed.'
            : 'Active and accepting pledges.'}
        </Text>
        <M3Button
          title={session.archived_at ? 'Unarchive Session' : 'Archive Session'}
          variant="tonal"
          disabled={savingSettings}
          onPress={() =>
            void saveSessionSettings(
              { archived: !session.archived_at },
              session.archived_at ? 'Session accepting pledges again' : 'Session archived'
            )
          }
          icon={
            session.archived_at ? (
              <ArchiveRestore size={16} color={palette.onSecondaryContainer} />
            ) : (
              <Archive size={16} color={palette.onSecondaryContainer} />
            )
          }
        />
      </M3Card>

      {/* Bottom Actions */}
      <View style={styles.bottomActions}>
        <M3Button
          title={savingSettings ? 'Saving & Pushing Live…' : 'Save Changes'}
          variant="filled"
          loading={savingSettings}
          onPress={() => void handleSaveSettings()}
          icon={<Save size={16} color={palette.onPrimary} />}
        />

        <M3Button
          title="Delete Session"
          variant="danger"
          disabled={savingSettings}
          onPress={() => setDeleteSessionOpen(true)}
          icon={<Trash2 size={16} color={palette.onErrorContainer} />}
        />
      </View>

      {/* Delete Entire Session Confirmation Dialog */}
      <M3Dialog
        open={deleteSessionOpen}
        title="Delete Entire Session?"
        onClose={() => {
          if (!deletingSession) setDeleteSessionOpen(false);
        }}
        actions={
          <>
            <M3Button
              title="Cancel"
              variant="text"
              disabled={deletingSession}
              onPress={() => setDeleteSessionOpen(false)}
            />
            <M3Button
              title="Delete Session"
              variant="danger"
              loading={deletingSession}
              onPress={() => void handleConfirmDeleteSession()}
            />
          </>
        }
      >
        <Text
          style={[
            styles.dialogBody,
            { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
          ]}
        >
          This permanently deletes{' '}
          <Text style={{ color: palette.onSurface, fontFamily: FONTS.bodyBold }}>
            {session.title}
          </Text>{' '}
          and all {pledges.length} recorded pledges. Export a ZIP or Excel backup first if you want
          to keep the records.
        </Text>
      </M3Dialog>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: 16,
  },
  card: {
    gap: 14,
  },
  iconHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    fontSize: 18,
  },
  statusDesc: {
    fontSize: 13,
    lineHeight: 19,
  },
  bottomActions: {
    gap: 10,
    paddingTop: 4,
  },
  dialogBody: {
    fontSize: 14,
    lineHeight: 20,
  },
});
