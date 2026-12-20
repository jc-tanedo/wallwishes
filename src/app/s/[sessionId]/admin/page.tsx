'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Button,
  Card,
  Dialog,
  IconButton,
  LoadingIndicator,
  Tab,
  TabContext,
  TabPanel,
  Tabs,
  TextField,
  TopAppBar,
  useSnackbar,
} from 'm3-expressive-react';
import {
  ArrowLeft,
  FileSpreadsheet,
  Image as ImageIcon,
  KeyRound,
  Monitor,
  PenTool,
  QrCode,
  Settings,
  Shield,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useAppTheme } from '@/components/AppThemeProvider';
import { HelpWikiButton } from '@/components/HelpWikiButton';
import { ShowcaseBackgroundEditor } from '@/components/ShowcaseBackgroundEditor';
import { AdminExportsTab } from '@/components/admin/AdminExportsTab';
import { AdminModerationTab } from '@/components/admin/AdminModerationTab';
import { AdminSettingsTab } from '@/components/admin/AdminSettingsTab';
import { SessionSharePanel } from '@/components/SessionSharePanel';
import { downloadAttachment } from '@/lib/download-attachment';
import { ThemeToggle } from '@/components/ThemeToggle';
import { confirmsSessionDeletion, createOrganizerClient, OrganizerRequestError } from '@/lib/organizer-client';
import { findOrganizerKey, forgetOrganizerSession, rememberOrganizerKey } from '@/lib/organizer-credentials';
import {
  countSessionPledges,
  type PledgeRecord,
  type SessionAdmin,
  type ShowcaseBackground,
  type ThemeMode,
} from '@/lib/types';
import { parseSessionInput, withBasePath } from '@/lib/url';
import { useAdminSyncScreen } from '@/lib/live-session/react';

type AdminTab = 'pledges' | 'exports' | 'share' | 'settings' | 'background';

function AdminDashboardInner() {
  const params = useParams<{ sessionId: string }>();
  const sessionId = params.sessionId;
  const searchParams = useSearchParams();
  const router = useRouter();
  const { setSeedColor } = useAppTheme();
  const { show } = useSnackbar();

  const [session, setSession] = useState<SessionAdmin | null>(null);
  const [pledges, setPledges] = useState<PledgeRecord[]>([]);
  const [adminToken, setAdminToken] = useState<string>('');
  const organizer = useMemo(() => createOrganizerClient(sessionId, adminToken), [sessionId, adminToken]);
  const [viaSuperAdmin, setViaSuperAdmin] = useState<boolean>(false);
  const [tokenInput, setTokenInput] = useState<string>('');
  const [verifying, setVerifying] = useState<boolean>(true);
  const [authorized, setAuthorized] = useState<boolean>(false);
  const [notFound, setNotFound] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string>('');

  const [activeTab, setActiveTab] = useState<AdminTab>('pledges');
  const [deleteTarget, setDeleteTarget] = useState<PledgeRecord | null>(null);
  const [deleteConfirmation, setDeleteConfirmation] = useState<string | null>(null);
  const [deletingSession, setDeletingSession] = useState(false);
  const setDeleteSessionOpen = (open: boolean) => setDeleteConfirmation(open ? '' : null);
  const canDelete = session?.id === sessionId && confirmsSessionDeletion(sessionId, deleteConfirmation)
    && !deletingSession;

  // Export state
  const [downloadingFormat, setDownloadingFormat] = useState<string | null>(null);
  const [posterTheme, setPosterTheme] = useState<ThemeMode>('light');
  const [copiedId, setCopiedId] = useState(false);

  // Settings form state
  const [draftBackground, setDraftBackground] = useState<ShowcaseBackground | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);

  const loadAdminData = useCallback(
    async (token: string) => {
      const client = createOrganizerClient(sessionId, token);
      try {
        const { session: loadedSession, authMethod } = await client.verify();
        const { pledges: loadedPledges } = await client.listPledges();
        setSession(loadedSession);
        setSeedColor(loadedSession.seed_color);
        setDraftBackground(loadedSession.showcase_background);
        setPledges(loadedPledges);
        const verifiedKey = authMethod === 'token' ? token : '';
        if (verifiedKey) rememberOrganizerKey(loadedSession, verifiedKey);
        setAdminToken(verifiedKey);
        setViaSuperAdmin(authMethod === 'super-admin');
      } catch (error) {
        if (error instanceof OrganizerRequestError) {
          if (error.status === 404) setNotFound(true);
          return false;
        }
        throw error;
      }
      setAuthorized(true);
      setAuthError('');
      return true;
    },
    [sessionId, setSeedColor]
  );

  // Initial auth check from URL query, sessionStorage, recent sessions, or active super-admin cookie
  useEffect(() => {
    let active = true;
    async function init() {
      setVerifying(true);
      try {
        const urlToken = searchParams.get('token')?.trim();
        const candidate = findOrganizerKey(sessionId, urlToken);
        const ok = await loadAdminData(candidate);
        if (!ok && active) {
          if (urlToken) {
            setAuthError('The admin token in the link is invalid.');
          }
          if (!candidate) {
            const sessRes = await fetch(withBasePath(`/api/sessions/${sessionId}`));
            if (sessRes.status === 404 && active) {
              setNotFound(true);
            } else if (sessRes.ok && active) {
              const data = await sessRes.json();
              setSession(data.session);
              setSeedColor(data.session.seed_color);
            }
          }
        }
      } catch {
        if (active) setAuthError('Unable to reach server to verify admin access.');
      } finally {
        if (active) setVerifying(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [sessionId, searchParams, loadAdminData, setSeedColor]);

  const live = useAdminSyncScreen(sessionId, adminToken, authorized);
  useEffect(() => {
    if (!authorized) return;
    if (live.access === 'active' && live.data) {
      setSession(live.data.session);
      setSeedColor(live.data.session.seed_color);
      setPledges(live.data.pledges);
    } else if (live.access !== 'active') {
      setAuthorized(false);
      setPledges([]);
      if (live.access === 'missing') setNotFound(true);
      else setAuthError('Organizer access expired. Enter an Organizer Key to continue.');
    }
  }, [authorized, live, setSeedColor]);

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = tokenInput.trim();
    if (!raw) return;

    const parsed = parseSessionInput(raw);
    const extracted = parsed?.adminToken || raw;
    setVerifying(true);
    try {
      if (!await loadAdminData(extracted)) {
        setAuthError('Invalid admin key. Paste the exact Admin token or saved Admin URL.');
      }
    } catch {
      setAuthError('Unable to reach server to verify admin access.');
    } finally {
      setVerifying(false);
    }
  };

  const handleToggleVisibility = useCallback(
    async (pledge: PledgeRecord, nextVisible: boolean) => {
      const nextHidden = !nextVisible;
      try {
        const data = await organizer.updatePledge(pledge.id, { is_hidden: nextHidden });
        setPledges((prev) => prev.map((p) => (p.id === pledge.id ? data.pledge : p)));
        void show(nextHidden ? 'Hidden from showcase wall' : 'Visible on showcase wall');
      } catch (error) {
        void show(error instanceof OrganizerRequestError ? error.message : 'Network error updating pledge');
      }
    },
    [organizer, show]
  );

  const handleModerate = useCallback(
    async (pledge: PledgeRecord, moderation_status: 'approved' | 'rejected') => {
      try {
        const data = await organizer.updatePledge(pledge.id, { moderation_status });
        setPledges((prev) => prev.map((p) => (p.id === pledge.id ? data.pledge : p)));
        void show(
          moderation_status === 'approved'
            ? 'Approved & spotlighted on big screen'
            : 'Rejected and kept hidden'
        );
      } catch (error) {
        void show(error instanceof OrganizerRequestError ? error.message : 'Network error moderating pledge');
      }
    },
    [organizer, show]
  );

  const handleSpotlight = useCallback(
    async (pledge: PledgeRecord) => {
      try {
        await organizer.spotlight(pledge.id);
        void show(`Spotlighted ${pledge.name || (session?.submission_type === 'textarea' ? 'review' : 'pledge')} on the big screen`);
      } catch (error) {
        void show(error instanceof OrganizerRequestError ? error.message : 'Network error triggering spotlight');
      }
    },
    [organizer, show, session?.submission_type]
  );

  const downloadSignature = useCallback(async (id: string) => {
    try {
      const file = await (session?.submission_type === 'textarea' ? organizer.artwork(id) : organizer.signature(id));
      downloadAttachment(file);
    } catch (error) {
      void show(error instanceof OrganizerRequestError ? error.message : `Could not download the ${session?.submission_type === 'textarea' ? 'review' : 'signature'} art`);
    }
  }, [organizer, show, session?.submission_type]);

  const handleConfirmDeletePledge = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    try {
      await organizer.deletePledge(target.id);
      setPledges((prev) => prev.filter((p) => p.id !== target.id));
      void show(`Deleted pledge from ${target.name || 'unnamed signer'}`);
    } catch (error) {
      void show(error instanceof OrganizerRequestError ? error.message : 'Network error deleting pledge');
    }
  };

  const saveSessionSettings = async (patch: Record<string, unknown>, message: string) => {
    if (savingSettings) return null;
    setSavingSettings(true);
    try {
      const data = await organizer.updateSession(patch);
      setSession(data.session);
      setSeedColor(data.session.seed_color);
      setDraftBackground(data.session.showcase_background);
      if (adminToken) rememberOrganizerKey(data.session, adminToken);
      void show(message);
      return data.session;
    } catch (error) {
      void show(error instanceof OrganizerRequestError ? error.message : 'Network error saving settings');
      return null;
    } finally {
      setSavingSettings(false);
    }
  };

  const handleDeleteSession = async () => {
    if (!canDelete || !deleteConfirmation) return;
    setDeletingSession(true);
    try {
      await organizer.deleteSession(deleteConfirmation);
      setDeleteSessionOpen(false);
      forgetOrganizerSession(sessionId);
      router.push('/');
    } catch (error) {
      setDeleteConfirmation('');
      void show(error instanceof OrganizerRequestError ? error.message : 'Network error deleting session');
    } finally {
      setDeletingSession(false);
    }
  };

  if (verifying) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4">
        <LoadingIndicator size={56} />
        <p className="text-sm font-medium text-[var(--md-sys-color-on-surface-variant)]">
          Verifying admin access…
        </p>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
        <h1 className="font-brand text-2xl font-bold">Session Not Found</h1>
        <Link href="/">
          <Button variant="filled" startIcon={<ArrowLeft className="h-4 w-4" />}>
            Back to Launcher
          </Button>
        </Link>
      </div>
    );
  }

  if (!authorized || !session) {
    return (
      <div className="min-h-screen flex flex-col">
        <TopAppBar
          variant="small"
          navigationIcon={
            <Link href="/">
              <IconButton variant="standard" aria-label="Home" icon={<ArrowLeft className="h-5 w-5" />} />
            </Link>
          }
          title={session ? `${session.title} — Admin` : `Session ${sessionId} — Admin`}
          actions={
            <div className="flex items-center gap-1.5">
              <HelpWikiButton defaultArticleId="exports-recovery" />
              <ThemeToggle variant="standard" />
            </div>
          }
        />
        <main className="mx-auto flex w-full max-w-lg flex-1 items-center justify-center px-4 py-10">
          <Card
            variant="elevated"
            className="w-full rounded-[28px] p-7 bg-[var(--md-sys-color-surface-container-low)]"
          >
            <form onSubmit={handleUnlockSubmit} className="flex flex-col gap-5">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]">
                  <KeyRound className="h-6 w-6" />
                </div>
                <div>
                  <h1 className="font-brand text-xl font-bold">Admin Console Locked</h1>
                  <p className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                    Paste your private Admin secret token or full saved Admin URL.
                  </p>
                </div>
              </div>

              <TextField
                variant="outlined"
                label="Admin Secret Token or URL"
                required
                placeholder="Paste token or https://.../admin?token=..."
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                error={Boolean(authError)}
                errorText={authError}
              />

              <Button type="submit" variant="filled" size="md" startIcon={<Shield className="h-4 w-4" />}>
                Unlock Admin Console
              </Button>
            </form>
          </Card>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <TopAppBar
        variant="small"
        navigationIcon={
          <Link href="/">
            <IconButton
              type="button"
              variant="standard"
              aria-label="Back to Launcher"
              icon={<ArrowLeft className="h-5 w-5" />}
            />
          </Link>
        }
        title={
          <span className="flex items-center gap-2 font-brand font-bold">
            <span className="truncate">{session.title}</span>
            <span className="rounded-full bg-[var(--md-sys-color-primary-container)] px-2.5 py-0.5 font-mono text-xs font-semibold text-[var(--md-sys-color-on-primary-container)]">
              {session.id}
            </span>
          </span>
        }
        subtitle={
          viaSuperAdmin
            ? session.archived_at
              ? 'Super-Admin Direct Access · Archived'
              : 'Super-Admin Direct Access'
            : session.archived_at
              ? 'Organizer Admin Console · Archived'
              : 'Organizer Admin Console'
        }
        actions={
          <div className="flex items-center gap-1 sm:gap-2 sm:pr-2">
            <Link href={`/s/${session.id}/pledge`} target="_blank">
              <span className="sm:hidden"><IconButton variant="standard" aria-label="Kiosk" icon={<PenTool className="h-5 w-5" />} /></span>
              <span className="hidden sm:inline-flex">
                <Button type="button" variant="tonal" size="xs" startIcon={<PenTool className="h-3.5 w-3.5" />}>Kiosk</Button>
              </span>
            </Link>
            <Link href={`/s/${session.id}/showcase`} target="_blank">
              <span className="sm:hidden"><IconButton variant="standard" aria-label="Big Screen" icon={<Monitor className="h-5 w-5" />} /></span>
              <span className="hidden sm:inline-flex">
                <Button type="button" variant="outlined" size="xs" startIcon={<Monitor className="h-3.5 w-3.5" />}>Big Screen</Button>
              </span>
            </Link>
            <HelpWikiButton defaultArticleId="moderation" />
            <ThemeToggle variant="standard" size="sm" />
          </div>
        }
      />

      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
        <TabContext
          value={activeTab}
          onChange={(_ev, next) => setActiveTab(next as AdminTab)}
        >
          <div className="overflow-x-auto rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)]">
            <Tabs variant="primary">
              <Tab
                value="pledges"
                label={`${session.submission_type === 'textarea' ? 'Reviews' : 'Pledges'} (${pledges.length})`}
                icon={<PenTool className="h-4 w-4" />}
                iconPosition="start"
              />
              <Tab
                value="exports"
                label="Exports & Wall Poster"
                icon={<FileSpreadsheet className="h-4 w-4" />}
                iconPosition="start"
              />
              <Tab
                value="share"
                label="Save & Share QR"
                icon={<QrCode className="h-4 w-4" />}
                iconPosition="start"
              />
              <Tab
                value="settings"
                label="Wall Settings"
                icon={<Settings className="h-4 w-4" />}
                iconPosition="start"
              />
              <Tab
                value="background"
                label="Background"
                icon={<ImageIcon className="h-4 w-4" />}
                iconPosition="start"
              />
            </Tabs>
          </div>

          {/* TAB 1: PLEDGES & MODERATION */}
          <AdminModerationTab pledges={pledges}
            grid={session} submissionType={session.submission_type ?? 'illustration'} requireModeration={session.require_moderation} handleToggleVisibility={handleToggleVisibility}
            handleModerate={handleModerate} handleSpotlight={handleSpotlight}
            downloadSignature={downloadSignature} setDeleteTarget={setDeleteTarget} />

          {/* TAB 2: EXPORTS & WALL POSTER */}
          <AdminExportsTab organizer={organizer} defaultTheme={session.default_theme} submissionType={session.submission_type ?? 'illustration'} counts={countSessionPledges(pledges)} />

          {/* TAB 3: SAVE & SHARE SESSION */}
          <TabPanel value="share" className="pt-4">
            <SessionSharePanel session={session} adminToken={adminToken} showDownload />
          </TabPanel>

          <TabPanel value="background" className="pt-4">
            <ShowcaseBackgroundEditor
              session={session}
              pledges={pledges}
              background={draftBackground}
              onChange={setDraftBackground}
              onSave={() => void saveSessionSettings({ showcase_background: draftBackground }, 'Showcase background saved')}
              saving={savingSettings}
            />
          </TabPanel>

          {/* TAB 4: WALL SETTINGS */}
          <AdminSettingsTab session={session} savingSettings={savingSettings} saveSessionSettings={saveSessionSettings} setDeleteSessionOpen={setDeleteSessionOpen} />
        </TabContext>
      </main>

      {/* Delete Single Pledge Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={session.submission_type === 'textarea' ? 'Delete Review?' : 'Delete Pledge?'}
        actions={
          <>
            <Button type="button" variant="text" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button type="button" variant="filled" onClick={handleConfirmDeletePledge}>
              Delete
            </Button>
          </>
        }
      >
        <p className="text-sm">
          Permanently remove <strong>{deleteTarget?.name || (session.submission_type === 'textarea' ? 'this review' : 'this pledge')}</strong> and its submission from this wall?
        </p>
      </Dialog>

      {/* Delete Entire Session Confirmation Dialog */}
      <Dialog
        open={deleteConfirmation !== null}
        onClose={() => { if (!deletingSession) setDeleteSessionOpen(false); }}
        title="Delete Entire Session?"
        actions={
          <>
            <Button type="button" variant="text" disabled={deletingSession} onClick={() => setDeleteSessionOpen(false)}>
              Cancel
            </Button>
            <Button type="button" variant="filled" disabled={!canDelete} onClick={handleDeleteSession}>
              {deletingSession ? 'Deleting…' : 'Delete Session'}
            </Button>
          </>
        }
      >
        <p className="break-words text-sm">
          This permanently deletes <strong>{session.title}</strong> and all {pledges.length}{' '}
          recorded {session.submission_type === 'textarea' ? 'reviews' : 'pledges'}. Export a ZIP or Excel backup first if you want to keep the records.
        </p>
        <p className="my-4 text-sm">
          Type <strong className="select-all font-mono">{session.id}</strong> to confirm. This cannot be undone.
        </p>
        <TextField
          label="Session ID"
          variant="outlined"
          value={deleteConfirmation ?? ''}
          onChange={event => setDeleteConfirmation(event.target.value)}
          disabled={deletingSession}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
        />
      </Dialog>
    </div>
  );
}

export default function AdminDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen flex-col items-center justify-center gap-4">
          <LoadingIndicator size={56} />
        </div>
      }
    >
      <AdminDashboardInner />
    </Suspense>
  );
}
