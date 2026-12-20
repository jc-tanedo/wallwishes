'use client';

import { canFloat } from '@/lib/branding';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Button, ButtonGroup, Card, LoadingIndicator, Slider, Switch, TabPanel, useSnackbar } from 'm3-expressive-react';
import { Archive, ArchiveRestore, Save, Shield, Sparkles, Trash2 } from 'lucide-react';
import { useAppTheme } from '@/components/AppThemeProvider';
import { KioskBrandingFields } from '@/components/BrandingFields';
import { LogoUploader } from '@/components/LogoUploader';
import { SeedColorPicker } from '@/components/SeedColorPicker';
import {
  SessionBrandingFields,
  SessionEngagementFields,
  SessionIntakeFields,
  SessionSafetyFields,
} from '@/components/SessionSettingsFields';
import {
  sessionToSettingsDraft,
  type FieldsConfig,
  type SessionAdmin,
} from '@/lib/types';
import { prepareSessionSettings, SESSION_NUMBER_SETTINGS, type SessionSettingsDraft } from '@/lib/session-config';

export function AdminSettingsTab({ session, savingSettings, saveSessionSettings, setDeleteSessionOpen }: {
  session: SessionAdmin;
  savingSettings: boolean;
  saveSessionSettings(patch: Record<string, unknown>, message: string): Promise<SessionAdmin | null>;
  setDeleteSessionOpen(open: boolean): void;
}) {
  const { setSeedColor } = useAppTheme();
  const { show } = useSnackbar();
  const [draft, setDraft] = useState<SessionSettingsDraft | null>(null);
  const setField = <K extends keyof SessionSettingsDraft>(
    key: K,
    value: React.SetStateAction<SessionSettingsDraft[K]>
  ) => setDraft((current) => current ? {
    ...current,
    [key]: typeof value === 'function' ? value(current[key]) : value,
  } : current);
  const bindField = <K extends keyof SessionSettingsDraft>(
    key: K
  ): React.Dispatch<React.SetStateAction<SessionSettingsDraft[K]>> => (value) => setField(key, value);
  const settingsBaseline = useRef<SessionAdmin | null>(null);

  const syncDraftFromSession = useCallback((s: SessionAdmin) => {
    settingsBaseline.current = s;
    setDraft(sessionToSettingsDraft(s));
  }, []);

  useEffect(() => {
    if (!settingsBaseline.current || settingsBaseline.current.id !== session.id) syncDraftFromSession(session);
  }, [session, syncDraftFromSession]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft || !settingsBaseline.current) return;
    const result = prepareSessionSettings(settingsBaseline.current, draft);
    if (result.status === 'invalid') {
      void show(result.message);
      return;
    }
    if (result.status === 'unchanged') return;
    const updated = await saveSessionSettings(result.patch, 'Settings saved & pushed live to connected screens');
    if (updated) syncDraftFromSession(updated);
  };

  const updateFieldConfig = (
    key: keyof FieldsConfig,
    patch: Partial<FieldsConfig[keyof FieldsConfig]>
  ) => {
    setField('fields_config', (prev) => ({
      ...prev,
      [key]: { ...prev[key], ...patch },
    }));
  };

  return (
  <TabPanel value="settings" className="pt-4">
    {draft && (
      <form onSubmit={handleSaveSettings} className="flex flex-col gap-6">
        <Card
          variant="outlined"
          className="flex flex-col gap-5 rounded-[24px] p-6 bg-[var(--md-sys-color-surface-container-low)]"
        >
          <h2 className="font-brand text-xl font-bold">Branding &amp; Theme</h2>
          <SessionBrandingFields title={draft.title} subtitle={draft.subtitle} statement={draft.pledge_statement}
            setDraftTitle={bindField('title')} setDraftSubtitle={bindField('subtitle')} setDraftStatement={bindField('pledge_statement')} submissionType={session.submission_type ?? 'illustration'} />
          <LogoUploader value={draft.logo_data_url} onChange={bindField('logo_data_url')} />

          <SeedColorPicker
            value={draft.seed_color}
            onChange={(hex) => {
              setField('seed_color', hex);
              setSeedColor(hex);
            }}
          />

          <div className="flex flex-col gap-2">
            <span className="text-sm font-semibold">Default Display Theme</span>
            <ButtonGroup
              variant="connected"
              size="sm"
              selectionMode="single"
              selectionRequired
              value={draft.default_theme}
              onChange={(_ev, val) => {
                if (val === 'light' || val === 'dark') {
                  setField('default_theme', val);
                }
              }}
            >
              <Button type="button" value="light" variant="outlined" size="sm">
                Light Mode
              </Button>
              <Button type="button" value="dark" variant="outlined" size="sm">
                Dark Mode
              </Button>
            </ButtonGroup>
          </div>
        </Card>

        <Card
          variant="outlined"
          className="flex flex-col gap-5 rounded-[24px] p-6 bg-[var(--md-sys-color-surface-container-low)]"
        >
          <h2 className="font-brand text-xl font-bold">
            Showcase Layout &amp; Kiosk Timing
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="flex items-center justify-between gap-4 text-sm font-semibold">
              Floating signatures
              <Switch
                disabled={!canFloat(draft.engagement_config)}
                selected={canFloat(draft.engagement_config) && draft.floating_signatures}
                onChange={(_ev, value) => setField('floating_signatures', value)}
              />
            </label>
            <label className="flex items-center justify-between gap-4 text-sm font-semibold">
              Show showcase header
              <Switch
                selected={draft.show_showcase_header}
                onChange={(_ev, value) => setField('show_showcase_header', value)}
              />
            </label>
            <label className="flex items-center justify-between gap-4 text-sm font-semibold">
              Show pledge names
              <Switch
                selected={draft.show_pledge_names}
                onChange={(_ev, value) => setField('show_pledge_names', value)}
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div className="space-y-2">
              <div className="flex justify-between text-sm font-semibold">
                <span>Maximum Wall Columns</span>
                <span className="font-mono">{draft.grid_columns} columns</span>
              </div>
              <Slider
                min={SESSION_NUMBER_SETTINGS.grid_columns.min}
                max={SESSION_NUMBER_SETTINGS.grid_columns.max}
                step={1}
                showTicks
                value={draft.grid_columns}
                onChange={(_ev, val) => setField('grid_columns', Number(val))}
              />
              <p className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                Starts at two columns and grows as pledges fill the wall.
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-sm font-semibold">
                <span>Wall Rows</span>
                <span className="font-mono">{draft.grid_rows} rows</span>
              </div>
              <Slider
                min={SESSION_NUMBER_SETTINGS.grid_rows.min}
                max={SESSION_NUMBER_SETTINGS.grid_rows.max}
                step={1}
                showTicks
                value={draft.grid_rows}
                onChange={(_ev, val) => setField('grid_rows', Number(val))}
              />
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-sm font-semibold">
                <span>Page Cycle Interval</span>
                <span className="font-mono">{draft.page_interval_seconds}s</span>
              </div>
              <Slider
                min={SESSION_NUMBER_SETTINGS.page_interval_seconds.min}
                max={SESSION_NUMBER_SETTINGS.page_interval_seconds.max}
                step={1}
                value={draft.page_interval_seconds}
                onChange={(_ev, val) => setField('page_interval_seconds', Number(val))}
              />
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-sm font-semibold">
                <span>Spotlight Duration</span>
                <span className="font-mono">{draft.spotlight_seconds}s</span>
              </div>
              <Slider
                min={SESSION_NUMBER_SETTINGS.spotlight_seconds.min}
                max={SESSION_NUMBER_SETTINGS.spotlight_seconds.max}
                step={1}
                value={draft.spotlight_seconds}
                onChange={(_ev, val) => setField('spotlight_seconds', Number(val))}
              />
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-sm font-semibold">
                <span>Kiosk Auto-Reset Delay</span>
                <span className="font-mono">{draft.kiosk_reset_seconds}s</span>
              </div>
              <Slider
                min={SESSION_NUMBER_SETTINGS.kiosk_reset_seconds.min}
                max={SESSION_NUMBER_SETTINGS.kiosk_reset_seconds.max}
                step={1}
                value={draft.kiosk_reset_seconds}
                onChange={(_ev, val) => setField('kiosk_reset_seconds', Number(val))}
              />
            </div>
          </div>
        </Card>

        <Card
          variant="outlined"
          className="flex flex-col gap-5 rounded-[24px] p-6 bg-[var(--md-sys-color-surface-container-low)]"
        >
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-[var(--md-sys-color-primary)]" />
            <h2 className="font-brand text-xl font-bold">
              Live Event Safety &amp; Kiosk Lock
            </h2>
          </div>
          <KioskBrandingFields config={draft.kiosk_config} setConfig={bindField('kiosk_config')} />
          <SessionSafetyFields kioskConfig={draft.kiosk_config} setKioskConfig={bindField('kiosk_config')}
            requireModeration={draft.require_moderation} setRequireModeration={bindField('require_moderation')} customAttractText />
        </Card>

        <Card
          variant="outlined"
          className="flex flex-col gap-5 rounded-[24px] p-6 bg-[var(--md-sys-color-surface-container-low)]"
        >
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[var(--md-sys-color-primary)]" />
            <h2 className="font-brand text-xl font-bold">
              Attendee Engagement &amp; Shareability
            </h2>
          </div>
          <SessionEngagementFields engagementConfig={draft.engagement_config} setEngagementConfig={bindField('engagement_config')} submissionType={session.submission_type ?? 'illustration'} />
        </Card>

        <Card
          variant="outlined"
          className="flex flex-col gap-4 rounded-[24px] p-6 bg-[var(--md-sys-color-surface-container-low)]"
        >
          <h2 className="font-brand text-xl font-bold">Intake Form Fields</h2>
          <SessionIntakeFields fields={draft.fields_config} onChange={updateFieldConfig} submissionType={session.submission_type ?? 'illustration'} />
        </Card>

        <Card variant="outlined" className="flex flex-wrap items-center justify-between gap-4 rounded-[24px] p-6">
          <div>
            <h2 className="font-brand text-xl font-bold">Session status</h2>
            <p className="mt-1 text-sm text-[var(--md-sys-color-on-surface-variant)]">
              {session.archived_at
                ? 'Archived. The showcase is available and the kiosk is closed.'
                : 'Active and accepting pledges.'}
            </p>
          </div>
          <Button
            type="button"
            variant="tonal"
            disabled={savingSettings}
            onClick={() => void saveSessionSettings(
              { archived: !session.archived_at },
              session.archived_at ? 'Session accepting pledges again' : 'Session archived'
            )}
            startIcon={session.archived_at ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
          >
            {session.archived_at ? 'Unarchive Session' : 'Archive Session'}
          </Button>
        </Card>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <Button
            type="button"
            variant="outlined"
            onClick={() => setDeleteSessionOpen(true)}
            startIcon={<Trash2 className="h-4 w-4 text-[var(--md-sys-color-error)]" />}
          >
            Delete Session
          </Button>

          <Button
            type="submit"
            variant="filled"
            size="md"
            disabled={savingSettings}
            startIcon={
              savingSettings ? (
                <LoadingIndicator size={18} color="currentColor" />
              ) : (
                <Save className="h-4 w-4" />
              )
            }
          >
            {savingSettings ? 'Saving & Pushing Live…' : 'Save Changes'}
          </Button>
        </div>
      </form>
    )}
  </TabPanel>
  );
}
