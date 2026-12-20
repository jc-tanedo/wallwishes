import { canFloat } from '@wallwishes/branding';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Archive, ArchiveRestore, Save, Shield, Sparkles, Trash2 } from 'lucide-react-native';
import { confirmsSessionDeletion } from '@wallwishes/organizer-client';
import { prepareSessionSettings, type SessionSettingsDraft } from '@wallwishes/session-config';
import {
  sessionToSettingsDraft,
  type FieldsConfig,
  type SessionAdmin,
} from '@wallwishes/types';
import { M3Button } from '@/components/ui/M3Button';
import { KioskBrandingFields } from '@/components/ui/BrandingFields';
import { M3Card } from '@/components/ui/M3Card';
import { M3Dialog } from '@/components/ui/M3Dialog';
import { M3TextField } from '@/components/ui/M3TextField';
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

  const [draft, setDraft] = useState<SessionSettingsDraft | null>(null);
  const bindDirtyField = <K extends keyof SessionSettingsDraft>(
    key: K
  ): React.Dispatch<React.SetStateAction<SessionSettingsDraft[K]>> => (value) => {
    dirtyRef.current = true;
    setDraft((current) => current ? {
      ...current,
      [key]: typeof value === 'function' ? value(current[key]) : value,
    } : current);
  };

  const [deleteConfirmation, setDeleteConfirmation] = useState<string | null>(null);
  const setDeleteSessionOpen = (open: boolean) => setDeleteConfirmation(open ? '' : null);
  const [deletingSession, setDeletingSession] = useState(false);

  const settingsBaseline = useRef<SessionAdmin | null>(null);
  const dirtyRef = useRef(false);
  const latestSavedSeedColorRef = useRef<string | null>(null);
  latestSavedSeedColorRef.current = session?.seed_color ?? null;

  const syncDraftFromSession = useCallback((s: SessionAdmin) => {
    settingsBaseline.current = s;
    dirtyRef.current = false;
    setDraft(sessionToSettingsDraft(s));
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

  if (!session || !draft) return null;

  const updateFieldConfig = (
    key: keyof FieldsConfig,
    patch: Partial<FieldsConfig[keyof FieldsConfig]>
  ) => {
    bindDirtyField('fields_config')((prev) => ({
      ...prev,
      [key]: { ...prev[key], ...patch },
    }));
  };

  const handleSaveSettings = async () => {
    if (!draft || !settingsBaseline.current) return;
    const result = prepareSessionSettings(settingsBaseline.current, draft);
    if (result.status === 'invalid') {
      show(result.message);
      return;
    }
    if (result.status === 'unchanged') {
      show('No changes to save');
      return;
    }

    const updated = await saveSessionSettings(
      result.patch,
      'Settings saved & pushed live to connected screens'
    );
    if (updated) {
      syncDraftFromSession(updated);
    }
  };

  const handleConfirmDeleteSession = async () => {
    if (deletingSession || !deleteConfirmation || !confirmsSessionDeletion(session.id, deleteConfirmation)) return;
    setDeletingSession(true);
    try {
      const deleted = await deleteSession(deleteConfirmation);
      setDeleteConfirmation(deleted ? null : '');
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
          title={draft.title}
          subtitle={draft.subtitle}
          statement={draft.pledge_statement}
          logoDataUrl={draft.logo_data_url}
          seedColor={draft.seed_color}
          defaultTheme={draft.default_theme}
          setTitle={bindDirtyField('title')}
          setSubtitle={bindDirtyField('subtitle')}
          setStatement={bindDirtyField('pledge_statement')}
          setLogoDataUrl={bindDirtyField('logo_data_url')}
          setSeedColor={(hex) => {
            bindDirtyField('seed_color')(hex);
            setSeedColor(hex);
          }}
          setDefaultTheme={bindDirtyField('default_theme')}
          optional={false}
        />
      </M3Card>

      {/* Card 2: Showcase Layout & Kiosk Timing */}
      <M3Card style={styles.card}>
        <Text style={[styles.sectionTitle, { color: palette.onSurface, fontFamily: FONTS.brandBold }]}>
          Showcase Layout & Kiosk Timing
        </Text>
        <SessionLayoutTimingSection
          floatingSignatures={draft.floating_signatures}
          floatingDisabled={!canFloat(draft.engagement_config)}
          showShowcaseHeader={draft.show_showcase_header}
          showPledgeNames={draft.show_pledge_names}
          gridColumns={draft.grid_columns}
          gridRows={draft.grid_rows}
          pageIntervalSeconds={draft.page_interval_seconds}
          spotlightSeconds={draft.spotlight_seconds}
          kioskResetSeconds={draft.kiosk_reset_seconds}
          setFloatingSignatures={bindDirtyField('floating_signatures')}
          setShowShowcaseHeader={bindDirtyField('show_showcase_header')}
          setShowPledgeNames={bindDirtyField('show_pledge_names')}
          setGridColumns={bindDirtyField('grid_columns')}
          setGridRows={bindDirtyField('grid_rows')}
          setPageIntervalSeconds={bindDirtyField('page_interval_seconds')}
          setSpotlightSeconds={bindDirtyField('spotlight_seconds')}
          setKioskResetSeconds={bindDirtyField('kiosk_reset_seconds')}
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
        <KioskBrandingFields config={draft.kiosk_config} setConfig={bindDirtyField('kiosk_config')} />
        <SessionSafetySection
          kioskConfig={draft.kiosk_config}
          setKioskConfig={bindDirtyField('kiosk_config')}
          requireModeration={draft.require_moderation}
          setRequireModeration={bindDirtyField('require_moderation')}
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
          engagementConfig={draft.engagement_config}
          setEngagementConfig={bindDirtyField('engagement_config')}
          showLayout={true}
        />
      </M3Card>

      {/* Card 5: Intake Form Fields */}
      <M3Card style={styles.card}>
        <Text style={[styles.sectionTitle, { color: palette.onSurface, fontFamily: FONTS.brandBold }]}>
          Intake Form Fields
        </Text>
        <SessionIntakeSection fields={draft.fields_config} onChange={updateFieldConfig} compact={false} />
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
        open={deleteConfirmation !== null}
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
              disabled={!confirmsSessionDeletion(session.id, deleteConfirmation)}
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
          and all {pledges.length} recorded {session.submission_type === 'textarea' ? 'reviews' : 'pledges'}.
          Export a ZIP or Excel backup first if you want to keep the records.
        </Text>
        <Text style={{ color: palette.onSurface, fontFamily: FONTS.bodyRegular }}>
          Type <Text style={{ fontFamily: FONTS.bodyBold }}>{session.id}</Text> to confirm. This cannot be undone.
        </Text>
        <M3TextField
          label="Session ID"
          value={deleteConfirmation ?? ''}
          onChangeText={setDeleteConfirmation}
          autoCapitalize="none"
          autoCorrect={false}
          editable={!deletingSession}
        />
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
