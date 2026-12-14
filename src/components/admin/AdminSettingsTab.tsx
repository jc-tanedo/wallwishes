'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Button, ButtonGroup, Card, LoadingIndicator, Slider, Switch, TabPanel, useSnackbar } from 'm3-expressive-react';
import { Archive, ArchiveRestore, Save, Shield, Sparkles, Trash2 } from 'lucide-react';
import { useAppTheme } from '@/components/AppThemeProvider';
import { LogoUploader } from '@/components/LogoUploader';
import { SeedColorPicker } from '@/components/SeedColorPicker';
import {
  SessionBrandingFields,
  SessionEngagementFields,
  SessionIntakeFields,
  SessionSafetyFields,
} from '@/components/SessionSettingsFields';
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
} from '@/lib/types';
import { dirtySessionSettings, SESSION_NUMBER_SETTINGS } from '@/lib/session-config';

export function AdminSettingsTab({ session, savingSettings, saveSessionSettings, setDeleteSessionOpen }: {
  session: SessionAdmin;
  savingSettings: boolean;
  saveSessionSettings(patch: Record<string, unknown>, message: string): Promise<SessionAdmin | null>;
  setDeleteSessionOpen(open: boolean): void;
}) {
  const { setSeedColor } = useAppTheme();
  const { show } = useSnackbar();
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
  const settingsBaseline = useRef<SessionAdmin | null>(null);

  const syncDraftFromSession = useCallback((s: SessionAdmin) => {
    settingsBaseline.current = s;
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
    if (!settingsBaseline.current || settingsBaseline.current.id !== session.id) syncDraftFromSession(session);
  }, [session, syncDraftFromSession]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftTitle.trim() || !draftFields) {
      void show('Event title is required');
      return;
    }

    const parsedKiosk = kioskConfigSchema.safeParse(draftKioskConfig);
    if (!parsedKiosk.success) {
      void show(parsedKiosk.error.issues[0]?.message || 'Invalid kiosk safety configuration');
      return;
    }

    const parsedEngagement = engagementConfigSchema.safeParse(draftEngagementConfig);
    if (!parsedEngagement.success) {
      void show(
        parsedEngagement.error.issues[0]?.message || 'Invalid engagement configuration'
      );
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
    if (Object.keys(patch).length > 0) {
      const updated = await saveSessionSettings(patch, 'Settings saved & pushed live to connected screens');
      if (updated) syncDraftFromSession(updated);
    }
  };

  const updateFieldConfig = (
    key: keyof FieldsConfig,
    patch: Partial<FieldsConfig[keyof FieldsConfig]>
  ) => {
    setDraftFields((prev) =>
      prev
        ? {
            ...prev,
            [key]: { ...prev[key], ...patch },
          }
        : prev
    );
  };

  return (
  <TabPanel value="settings" className="pt-4">
    {draftFields && (
      <form onSubmit={handleSaveSettings} className="flex flex-col gap-6">
        <Card
          variant="outlined"
          className="flex flex-col gap-5 rounded-[24px] p-6 bg-[var(--md-sys-color-surface-container-low)]"
        >
          <h2 className="font-brand text-xl font-bold">Branding &amp; Theme</h2>
          <SessionBrandingFields title={draftTitle} subtitle={draftSubtitle} statement={draftStatement}
            setDraftTitle={setDraftTitle} setDraftSubtitle={setDraftSubtitle} setDraftStatement={setDraftStatement} />
          <LogoUploader value={draftLogo} onChange={setDraftLogo} />

          <SeedColorPicker
            value={draftSeedColor}
            onChange={(hex) => {
              setDraftSeedColor(hex);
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
              value={draftDefaultTheme}
              onChange={(_ev, val) => {
                if (val === 'light' || val === 'dark') {
                  setDraftDefaultTheme(val);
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
                selected={draftFloatingSignatures}
                onChange={(_ev, value) => setDraftFloatingSignatures(value)}
              />
            </label>
            <label className="flex items-center justify-between gap-4 text-sm font-semibold">
              Show showcase header
              <Switch
                selected={draftShowShowcaseHeader}
                onChange={(_ev, value) => setDraftShowShowcaseHeader(value)}
              />
            </label>
            <label className="flex items-center justify-between gap-4 text-sm font-semibold">
              Show pledge names
              <Switch
                selected={draftShowPledgeNames}
                onChange={(_ev, value) => setDraftShowPledgeNames(value)}
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div className="space-y-2">
              <div className="flex justify-between text-sm font-semibold">
                <span>Maximum Wall Columns</span>
                <span className="font-mono">{draftCols} columns</span>
              </div>
              <Slider
                min={SESSION_NUMBER_SETTINGS.grid_columns.min}
                max={SESSION_NUMBER_SETTINGS.grid_columns.max}
                step={1}
                showTicks
                value={draftCols}
                onChange={(_ev, val) => setDraftCols(Number(val))}
              />
              <p className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                Starts at two columns and grows as pledges fill the wall.
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-sm font-semibold">
                <span>Wall Rows</span>
                <span className="font-mono">{draftRows} rows</span>
              </div>
              <Slider
                min={SESSION_NUMBER_SETTINGS.grid_rows.min}
                max={SESSION_NUMBER_SETTINGS.grid_rows.max}
                step={1}
                showTicks
                value={draftRows}
                onChange={(_ev, val) => setDraftRows(Number(val))}
              />
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-sm font-semibold">
                <span>Page Cycle Interval</span>
                <span className="font-mono">{draftPageInterval}s</span>
              </div>
              <Slider
                min={SESSION_NUMBER_SETTINGS.page_interval_seconds.min}
                max={SESSION_NUMBER_SETTINGS.page_interval_seconds.max}
                step={1}
                value={draftPageInterval}
                onChange={(_ev, val) => setDraftPageInterval(Number(val))}
              />
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-sm font-semibold">
                <span>Spotlight Duration</span>
                <span className="font-mono">{draftSpotlightSeconds}s</span>
              </div>
              <Slider
                min={SESSION_NUMBER_SETTINGS.spotlight_seconds.min}
                max={SESSION_NUMBER_SETTINGS.spotlight_seconds.max}
                step={1}
                value={draftSpotlightSeconds}
                onChange={(_ev, val) => setDraftSpotlightSeconds(Number(val))}
              />
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-sm font-semibold">
                <span>Kiosk Auto-Reset Delay</span>
                <span className="font-mono">{draftResetSeconds}s</span>
              </div>
              <Slider
                min={SESSION_NUMBER_SETTINGS.kiosk_reset_seconds.min}
                max={SESSION_NUMBER_SETTINGS.kiosk_reset_seconds.max}
                step={1}
                value={draftResetSeconds}
                onChange={(_ev, val) => setDraftResetSeconds(Number(val))}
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
          <SessionSafetyFields kioskConfig={draftKioskConfig} setKioskConfig={setDraftKioskConfig}
            requireModeration={draftRequireModeration} setRequireModeration={setDraftRequireModeration} customAttractText />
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
          <SessionEngagementFields engagementConfig={draftEngagementConfig} setEngagementConfig={setDraftEngagementConfig} />
        </Card>

        <Card
          variant="outlined"
          className="flex flex-col gap-4 rounded-[24px] p-6 bg-[var(--md-sys-color-surface-container-low)]"
        >
          <h2 className="font-brand text-xl font-bold">Intake Form Fields</h2>
          <SessionIntakeFields fields={draftFields} onChange={updateFieldConfig} />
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
