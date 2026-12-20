'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Button,
  Card,
  Dialog,
  IconButton,
  Tab,
  TabContext,
  TabPanel,
  Tabs,
  TextField,
  TopAppBar,
  useSnackbar,
} from 'm3-expressive-react';
import {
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
import { HelpWikiButton } from '@/components/HelpWikiButton';
import { SessionAccessDialog } from '@/components/SessionAccessDialog';
import { SessionManagement } from '@/components/SessionManagement';
import { ThemeToggle } from '@/components/ThemeToggle';
import { WallCreationWizard } from '@/components/WallCreationWizard';
import { getRecentSessions, removeRecentSession, saveRecentSession, type RecentSessionEntry } from '@/lib/recent-sessions';
import type {
  SessionCounts,
  SessionAdmin,
  SessionSummary,
} from '@/lib/types';
import type { DashboardRole } from '@/lib/dashboard-auth';
import { parseSessionInput, withBasePath } from '@/lib/url';
import { findOrganizerKey, rememberOrganizerKey } from '@/lib/organizer-credentials';

export function Dashboard({ role }: { role: DashboardRole }) {
  const router = useRouter();
  const isSuperAdmin = role === 'super-admin';
  const [signingOut, setSigningOut] = useState(false);
  const { mode, setSeedColor } = useAppTheme();
  const { show } = useSnackbar();

  const [managedSessions, setManagedSessions] = useState<SessionSummary[] | null>(null);
  const [dashboardTab, setDashboardTab] = useState('launcher');

  // Created session dialog state
  const [createdSession, setCreatedSession] = useState<{
    session: SessionAdmin;
    adminToken: string;
  } | null>(null);

  // Resume session state
  const [resumeInput, setResumeInput] = useState('');
  const [lookingUp, setLookingUp] = useState(false);
  const [resolvedSession, setResolvedSession] = useState<{
    session: SessionAdmin;
    counts: SessionCounts;
    adminToken?: string;
  } | null>(null);
  const [recentSessions, setRecentSessions] = useState<RecentSessionEntry[]>([]);
  const [removeTarget, setRemoveTarget] = useState<RecentSessionEntry | null>(null);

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

  const rememberCreatedSession = (created: { session: SessionAdmin; adminToken: string }) => {
    const { session, adminToken } = created;
    setRecentSessions(rememberOrganizerKey(session, adminToken));
    setCreatedSession(created);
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

      const savedToken = findOrganizerKey(parsed.sessionId, parsed.adminToken);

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
            <HelpWikiButton defaultArticleId="getting-started" />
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

        {/* Guided Wall Creation Wizard */}
        <WallCreationWizard onCreated={rememberCreatedSession} />

        {/* Resume Session + Recent Sessions */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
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
                        onClick={() => setRemoveTarget(entry)}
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

      <Dialog
        open={Boolean(removeTarget)}
        title="Remove from Recent Sessions?"
        onClose={() => setRemoveTarget(null)}
        actions={
          <>
            <Button type="button" variant="text" onClick={() => setRemoveTarget(null)}>Cancel</Button>
            <Button type="button" variant="filled" onClick={() => {
              if (!removeTarget) return;
              setRecentSessions(removeRecentSession(removeTarget.sessionId));
              setRemoveTarget(null);
            }}>
              Remove from Recent
            </Button>
          </>
        }
      >
        <p className="break-words text-sm">
          Remove <strong>{removeTarget?.title}</strong> ({removeTarget?.sessionId}) from this browser’s recent list?
          The event and its submissions will stay on the server.
        </p>
        {removeTarget?.adminToken && (
          <p className="mt-2 text-sm">This also removes the organizer key from the list. Save your access card first.</p>
        )}
      </Dialog>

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
