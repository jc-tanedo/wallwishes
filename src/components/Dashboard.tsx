'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Button,
  ButtonGroup,
  Card,
  Chip,
  Divider,
  IconButton,
  LoadingIndicator,
  Switch,
  Tab,
  TabContext,
  TabPanel,
  Tabs,
  TextField,
  TopAppBar,
  useSnackbar,
} from 'm3-expressive-react';
import {
  ArrowRight,
  LogOut,
  Monitor,
  PenTool,
  QrCode,
  Search,
  Shield,
  Sparkles,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'motion/react';
import { useAppTheme } from '@/components/AppThemeProvider';
import { LogoUploader } from '@/components/LogoUploader';
import { SeedColorPicker } from '@/components/SeedColorPicker';
import { SessionAccessDialog } from '@/components/SessionAccessDialog';
import { SessionManagement } from '@/components/SessionManagement';
import { ThemeToggle } from '@/components/ThemeToggle';
import {
  getRecentSessions,
  removeRecentSession,
  saveRecentSession,
  type RecentSessionEntry,
} from '@/lib/recent-sessions';
import {
  DEFAULT_FIELDS_CONFIG,
  type FieldsConfig,
  type SessionCounts,
  type SessionPublic,
  type SessionSummary,
  type ThemeMode,
} from '@/lib/types';
import type { DashboardRole } from '@/lib/dashboard-auth';
import { parseSessionInput, withBasePath } from '@/lib/url';

export function Dashboard({ role }: { role: DashboardRole }) {
  const router = useRouter();
  const isSuperAdmin = role === 'super-admin';
  const [signingOut, setSigningOut] = useState(false);
  const { mode, setMode, seedColor, setSeedColor } = useAppTheme();
  const { show } = useSnackbar();

  // Create form state
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [pledgeStatement, setPledgeStatement] = useState(
    'Every pledge leaves a lasting mark. Sign below to join the wall.'
  );
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(null);
  const [defaultTheme, setDefaultTheme] = useState<ThemeMode>('light');
  const [showPledgeNames, setShowPledgeNames] = useState(true);
  const [fieldsConfig, setFieldsConfig] = useState<FieldsConfig>(DEFAULT_FIELDS_CONFIG);
  const [creating, setCreating] = useState(false);
  const [managedSessions, setManagedSessions] = useState<SessionSummary[] | null>(null);
  const [dashboardTab, setDashboardTab] = useState('launcher');

  // Created session dialog state
  const [createdSession, setCreatedSession] = useState<{
    session: SessionPublic;
    adminToken: string;
  } | null>(null);

  // Resume session state
  const [resumeInput, setResumeInput] = useState('');
  const [lookingUp, setLookingUp] = useState(false);
  const [resolvedSession, setResolvedSession] = useState<{
    session: SessionPublic;
    counts: SessionCounts;
    adminToken?: string;
  } | null>(null);
  const [recentSessions, setRecentSessions] = useState<RecentSessionEntry[]>([]);

  useEffect(() => {
    setRecentSessions(getRecentSessions());
  }, []);

  const refreshManagedSessions = useCallback(async () => {
    const response = await fetch(withBasePath('/api/dashboard/sessions'));
    if (response.status === 403) {
      router.refresh();
      return;
    }
    if (!response.ok) throw new Error('Could not load the session list');

    const data = await response.json();
    setManagedSessions(data.sessions);
  }, [router]);

  useEffect(() => {
    if (isSuperAdmin) void refreshManagedSessions().catch(() => {});
  }, [isSuperAdmin, refreshManagedSessions]);

  const signOut = async () => {
    setSigningOut(true);
    try {
      const response = await fetch(withBasePath('/api/dashboard/auth'), { method: 'DELETE' });
      if (!response.ok) throw new Error('Sign-out failed');
      router.refresh();
    } catch {
      void show('Could not sign out. Please try again.');
      setSigningOut(false);
    }
  };

  const rememberCreatedSession = (created: { session: SessionPublic; adminToken: string }) => {
    const { session, adminToken } = created;
    setRecentSessions(saveRecentSession({
      sessionId: session.id,
      title: session.title,
      seedColor: session.seed_color,
      adminToken,
      lastVisitedAt: new Date().toISOString(),
    }));
    setCreatedSession(created);
  };

  const handleSeedColorChange = (hex: string) => {
    setSeedColor(hex);
  };

  const toggleField = (key: keyof FieldsConfig) => {
    setFieldsConfig((prev) => ({
      ...prev,
      [key]: {
        ...prev[key],
        enabled: !prev[key].enabled,
      },
    }));
  };

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await fetch(withBasePath('/api/sessions'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim() || undefined,
          subtitle: subtitle.trim(),
          pledge_statement: pledgeStatement.trim() || undefined,
          logo_data_url: logoDataUrl,
          seed_color: seedColor,
          default_theme: defaultTheme,
          show_pledge_names: showPledgeNames,
          fields_config: fieldsConfig,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        void show(data.error || 'Failed to create pledge wall');
        return;
      }

      rememberCreatedSession(data);
      void show('Pledge wall created and saved');
    } catch {
      void show('Network error while creating session');
    } finally {
      setCreating(false);
    }
  };

  const handleLookupSession = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseSessionInput(resumeInput);
    if (!parsed) {
      void show('Enter a valid Session ID or session URL');
      return;
    }

    setLookingUp(true);
    setResolvedSession(null);
    try {
      const res = await fetch(withBasePath(`/api/sessions/${parsed.sessionId}`));
      const data = await res.json();
      if (!res.ok) {
        void show(data.error || 'Session not found');
        return;
      }

      const savedToken =
        parsed.adminToken ||
        recentSessions.find((s) => s.sessionId === parsed.sessionId)?.adminToken;

      const nextRecent = saveRecentSession({
        sessionId: data.session.id,
        title: data.session.title,
        seedColor: data.session.seed_color,
        adminToken: savedToken,
        lastVisitedAt: new Date().toISOString(),
      });
      setRecentSessions(nextRecent);

      setResolvedSession({
        session: data.session,
        counts: data.counts,
        adminToken: savedToken,
      });
      setSeedColor(data.session.seed_color);
    } catch {
      void show('Failed to look up session');
    } finally {
      setLookingUp(false);
    }
  };

  return (
    <TabContext
      value={dashboardTab}
      onChange={(_event, tab) => {
        setDashboardTab(String(tab));
        if (tab === 'sessions') void refreshManagedSessions().catch(() => void show('Could not refresh the session list'));
      }}
    >
      <TopAppBar
        variant="small"
        title={
          <span className="flex items-center gap-2.5 font-brand font-bold">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]">
              <Sparkles className="h-4 w-4" />
            </span>
            <span>WallWishes</span>
          </span>
        }
        subtitle={isSuperAdmin ? 'Super admin' : 'Organizer dashboard'}
        actions={
          <div className="flex items-center gap-2 pr-2">
            <span className="hidden sm:inline-flex items-center rounded-full bg-[var(--md-sys-color-secondary-container)] px-3 py-1 text-xs font-semibold text-[var(--md-sys-color-on-secondary-container)]">
              {mode === 'dark' ? 'Dark Mode' : 'Light Mode'}
            </span>
            <ThemeToggle />
            <Button
              type="button"
              variant="outlined"
              size="xs"
              disabled={signingOut}
              onClick={() => void signOut()}
              startIcon={<LogOut className="h-3.5 w-3.5" />}
            >
              Sign out
            </Button>
          </div>
        }
      />

      {isSuperAdmin && (
        <div className="mx-auto w-full max-w-7xl px-4 pt-5 sm:px-6 lg:px-8">
          <Tabs variant="primary" aria-label="Dashboard">
            <Tab value="launcher" label="Launcher" />
            <Tab value="sessions" label="Sessions" />
          </Tabs>
        </div>
      )}
      <TabPanel value="launcher" className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-4 py-8 sm:px-6 lg:px-8">
        {/* Expressive Hero Banner */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.2, 0, 0, 1] }}
          className="relative overflow-hidden rounded-[32px] bg-[var(--md-sys-color-primary-container)] px-6 py-8 text-[var(--md-sys-color-on-primary-container)] sm:px-10 sm:py-10"
        >
          <div className="relative z-10 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl space-y-2.5">
              <div className="inline-flex items-center gap-2 rounded-full bg-[var(--md-sys-color-surface)]/75 px-3 py-1 text-xs font-semibold text-[var(--md-sys-color-on-surface)]">
                <QrCode className="h-3.5 w-3.5 text-[var(--md-sys-color-primary)]" />
                <span>Guest access by session ID or QR code</span>
              </div>
              <h1 className="font-brand text-3xl font-extrabold tracking-tight sm:text-4xl">
                Every pledge leaves a lasting mark.
              </h1>
              <p className="text-sm sm:text-base opacity-90">
                Launch a touch-friendly Pledge Kiosk, stream live vector signatures onto a Big
                Screen Showcase wall with spotlight reveals, and export Excel sheets, SVGs, PNGs,
                ZIP archives, or printable wall posters from your private Admin console.
              </p>
            </div>

            <div className="flex flex-wrap gap-2.5 lg:flex-col lg:items-end">
              <div className="flex items-center gap-2 rounded-2xl bg-[var(--md-sys-color-surface)]/80 px-4 py-2.5 text-xs font-semibold text-[var(--md-sys-color-on-surface)]">
                <PenTool className="h-4 w-4 text-[var(--md-sys-color-primary)]" />
                <span>Vector SVG Signatures</span>
              </div>
              <div className="flex items-center gap-2 rounded-2xl bg-[var(--md-sys-color-surface)]/80 px-4 py-2.5 text-xs font-semibold text-[var(--md-sys-color-on-surface)]">
                <Monitor className="h-4 w-4 text-[var(--md-sys-color-primary)]" />
                <span>Real-Time SSE LED Wall</span>
              </div>
            </div>
          </div>
        </motion.section>

        {/* Main Workspace Grid */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Create New Pledge Wall */}
          <Card
            variant="elevated"
            className="lg:col-span-7 rounded-[28px] p-6 sm:p-8 bg-[var(--md-sys-color-surface-container-low)]"
          >
            <form onSubmit={handleCreateSession} className="flex flex-col gap-6">
              <div>
                <h2 className="font-brand text-2xl font-bold text-[var(--md-sys-color-on-surface)]">
                  Create a Pledge Wall Session
                </h2>
                <p className="mt-1 text-sm text-[var(--md-sys-color-on-surface-variant)]">
                  All branding &amp; theme options below have ready-to-go defaults — customize or
                  launch in one click.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <TextField
                  variant="outlined"
                  label="Event Title (Optional)"
                  placeholder="Community Pledge Wall"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
                <TextField
                  variant="outlined"
                  label="Host / Subtitle (Optional)"
                  placeholder="e.g. World Gold Council"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                />
              </div>

              <TextField
                variant="outlined"
                label="Pledge Statement (Optional)"
                multiline
                rows={2}
                placeholder="Every pledge leaves a lasting mark. Sign below to join the wall."
                value={pledgeStatement}
                onChange={(e) => setPledgeStatement(e.target.value)}
              />

              <LogoUploader value={logoDataUrl} onChange={setLogoDataUrl} />

              <SeedColorPicker value={seedColor} onChange={handleSeedColorChange} />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-2">
                  <span className="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
                    Default Screen Theme
                  </span>
                  <ButtonGroup
                    variant="connected"
                    size="sm"
                    selectionMode="single"
                    selectionRequired
                    value={defaultTheme}
                    onChange={(_ev, val) => {
                      if (val === 'light' || val === 'dark') {
                        setDefaultTheme(val);
                        setMode(val, true);
                      }
                    }}
                    aria-label="Default screen theme"
                  >
                    <Button type="button" value="light" variant="outlined" size="sm">
                      Light Mode
                    </Button>
                    <Button type="button" value="dark" variant="outlined" size="sm">
                      Dark Mode
                    </Button>
                  </ButtonGroup>
                  <label className="mt-2 flex items-center justify-between gap-4 text-sm font-medium">
                    Show pledge names
                    <Switch
                      selected={showPledgeNames}
                      onChange={(_ev, value) => setShowPledgeNames(value)}
                    />
                  </label>
                </div>

                <div className="flex flex-col gap-2">
                  <span className="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
                    Optional Intake Fields
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <Chip
                      type="button"
                      variant="filter"
                      label="Org / Role"
                      selected={fieldsConfig.organization.enabled}
                      onChange={() => toggleField('organization')}
                    />
                    <Chip
                      type="button"
                      variant="filter"
                      label="Email"
                      selected={fieldsConfig.email.enabled}
                      onChange={() => toggleField('email')}
                    />
                    <Chip
                      type="button"
                      variant="filter"
                      label="Phone"
                      selected={fieldsConfig.phone.enabled}
                      onChange={() => toggleField('phone')}
                    />
                    <Chip
                      type="button"
                      variant="filter"
                      label="Pledge Note"
                      selected={fieldsConfig.message.enabled}
                      onChange={() => toggleField('message')}
                    />
                  </div>
                </div>
              </div>

              <Divider />

              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                  Generates a unique Session ID, public Kiosk &amp; Showcase QRs, plus a private Admin
                  QR.
                </p>

                <Button
                  type="submit"
                  variant="filled"
                  size="md"
                  disabled={creating}
                  endIcon={
                    creating ? (
                      <LoadingIndicator size={18} color="currentColor" />
                    ) : (
                      <ArrowRight className="h-4 w-4" />
                    )
                  }
                >
                  {creating ? 'Creating Session…' : 'Create Pledge Wall'}
                </Button>
              </div>
            </form>
          </Card>

          {/* Right Column: Resume Session + Recent Sessions */}
          <div className="flex flex-col gap-6 lg:col-span-5">
            <Card
              variant="outlined"
              className="rounded-[28px] p-6 bg-[var(--md-sys-color-surface-container-low)]"
            >
              <form onSubmit={handleLookupSession} className="flex flex-col gap-4">
                <div>
                  <h2 className="font-brand text-xl font-bold text-[var(--md-sys-color-on-surface)]">
                    Save &amp; Resume Session
                  </h2>
                  <p className="mt-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                    Paste a saved Session ID (e.g. <span className="font-mono">k7m4p9x2</span>) or any
                    saved Kiosk / Showcase / Admin URL.
                  </p>
                </div>

                <div className="flex gap-2">
                  <div className="flex-1">
                    <TextField
                      variant="outlined"
                      label="Session ID or Saved URL"
                      placeholder="k7m4p9x2 or https://..."
                      value={resumeInput}
                      onChange={(e) => setResumeInput(e.target.value)}
                      startIcon={<Search className="h-4 w-4" />}
                    />
                  </div>
                </div>

                <Button
                  type="submit"
                  variant="tonal"
                  size="sm"
                  disabled={lookingUp || !resumeInput.trim()}
                >
                  {lookingUp ? 'Looking up…' : 'Load Session'}
                </Button>
              </form>

              {resolvedSession && (
                <div className="mt-5 flex flex-col gap-3 rounded-2xl bg-[var(--md-sys-color-surface-container)] p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-brand text-base font-bold">
                        {resolvedSession.session.title}
                      </div>
                      <div className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                        ID: <span className="font-mono font-semibold">{resolvedSession.session.id}</span> •{' '}
                        {resolvedSession.counts.visible} visible pledges
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Link href={`/s/${resolvedSession.session.id}/pledge`}>
                      <Button type="button" variant="filled" size="xs" startIcon={<PenTool className="h-3.5 w-3.5" />}>
                        Pledge Kiosk
                      </Button>
                    </Link>
                    <Link href={`/s/${resolvedSession.session.id}/showcase`}>
                      <Button type="button" variant="tonal" size="xs" startIcon={<Monitor className="h-3.5 w-3.5" />}>
                        Big Screen
                      </Button>
                    </Link>
                    <Link
                      href={
                        resolvedSession.adminToken
                          ? `/s/${resolvedSession.session.id}/admin?token=${encodeURIComponent(resolvedSession.adminToken)}`
                          : `/s/${resolvedSession.session.id}/admin`
                      }
                    >
                      <Button type="button" variant="outlined" size="xs" startIcon={<Shield className="h-3.5 w-3.5" />}>
                        Admin
                      </Button>
                    </Link>
                  </div>
                </div>
              )}
            </Card>

            <Card
              variant="outlined"
              className="flex-1 rounded-[28px] p-6 bg-[var(--md-sys-color-surface-container-low)]"
            >
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-brand text-lg font-bold text-[var(--md-sys-color-on-surface)]">
                  Recent Sessions on This Browser
                </h2>
                <span className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                  {recentSessions.length} saved
                </span>
              </div>

              {recentSessions.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[var(--md-sys-color-outline-variant)] p-6 text-center text-xs text-[var(--md-sys-color-on-surface-variant)]">
                  Sessions you create or open appear here automatically for quick reopening.
                </div>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {recentSessions.map((entry) => (
                    <div
                      key={entry.sessionId}
                      className="flex flex-col gap-2.5 rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className="h-3.5 w-3.5 shrink-0 rounded-full ring-1 ring-black/15"
                            style={{ backgroundColor: entry.seedColor }}
                          />
                          <div className="min-w-0">
                            <div className="truncate text-sm font-bold text-[var(--md-sys-color-on-surface)]">
                              {entry.title}
                            </div>
                            <div className="font-mono text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                              {entry.sessionId}
                              {entry.adminToken ? ' • Admin Key Saved' : ''}
                            </div>
                          </div>
                        </div>

                        <IconButton
                          type="button"
                          variant="standard"
                          size="xs"
                          aria-label={`Remove ${entry.title} from recent`}
                          onClick={() => setRecentSessions(removeRecentSession(entry.sessionId))}
                          icon={<Trash2 className="h-3.5 w-3.5" />}
                        />
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        <Link href={`/s/${entry.sessionId}/pledge`}>
                          <Button type="button" variant="tonal" size="xs">
                            Kiosk
                          </Button>
                        </Link>
                        <Link href={`/s/${entry.sessionId}/showcase`}>
                          <Button type="button" variant="tonal" size="xs">
                            Showcase
                          </Button>
                        </Link>
                        <Link
                          href={
                            entry.adminToken
                              ? `/s/${entry.sessionId}/admin?token=${encodeURIComponent(entry.adminToken)}`
                              : `/s/${entry.sessionId}/admin`
                          }
                        >
                          <Button type="button" variant="outlined" size="xs">
                            Admin
                          </Button>
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      </TabPanel>
      {isSuperAdmin && (
        <TabPanel value="sessions" className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          {managedSessions ? (
            <SessionManagement sessions={managedSessions} onRefresh={refreshManagedSessions} onImport={rememberCreatedSession} />
          ) : (
            <div className="flex items-center gap-3">
              <span className="text-sm">Session list not loaded</span>
              <Button type="button" variant="text" onClick={() => void refreshManagedSessions().catch(() => void show('Could not load the session list'))}>
                Refresh
              </Button>
            </div>
          )}
        </TabPanel>
      )}

      {createdSession && (
        <SessionAccessDialog
          open={Boolean(createdSession)}
          onClose={() => setCreatedSession(null)}
          session={createdSession.session}
          adminToken={createdSession.adminToken}
        />
      )}
    </TabContext>
  );
}
