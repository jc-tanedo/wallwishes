'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Button,
  ButtonGroup,
  Card,
  Dialog,
  IconButton,
  LoadingIndicator,
  Slider,
  Switch,
  Tab,
  TabContext,
  TabPanel,
  Tabs,
  TextField,
  Tooltip,
  TopAppBar,
  useSnackbar,
} from 'm3-expressive-react';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from '@tanstack/react-table';
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Check,
  Copy,
  Download,
  FileArchive,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  KeyRound,
  Monitor,
  PenTool,
  QrCode,
  Save,
  Search,
  Settings,
  Shield,
  Sparkles,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { AnimatedSignature } from '@/components/AnimatedSignature';
import { useAppTheme } from '@/components/AppThemeProvider';
import { LogoUploader } from '@/components/LogoUploader';
import { QrCodeCard } from '@/components/QrCodeCard';
import { SeedColorPicker } from '@/components/SeedColorPicker';
import { ShowcaseBackgroundEditor } from '@/components/ShowcaseBackgroundEditor';
import { downloadSessionAccessCardPng } from '@/components/SessionAccessDialog';
import { ThemeToggle } from '@/components/ThemeToggle';
import { getRecentSessions, removeRecentSession, saveRecentSession } from '@/lib/recent-sessions';
import type { FieldsConfig, PledgeRecord, SessionPublic, ShowcaseBackground, ThemeMode } from '@/lib/types';
import { buildPublicUrl, parseSessionInput, withBasePath } from '@/lib/url';

type VisibilityFilter = 'all' | 'visible' | 'hidden';
type AdminTab = 'pledges' | 'exports' | 'share' | 'settings' | 'background';

const columnHelper = createColumnHelper<PledgeRecord>();

function AdminDashboardInner() {
  const params = useParams<{ sessionId: string }>();
  const sessionId = params.sessionId;
  const searchParams = useSearchParams();
  const router = useRouter();
  const { setSeedColor } = useAppTheme();
  const { show } = useSnackbar();

  const [session, setSession] = useState<SessionPublic | null>(null);
  const [pledges, setPledges] = useState<PledgeRecord[]>([]);
  const [adminToken, setAdminToken] = useState<string>('');
  const [tokenInput, setTokenInput] = useState<string>('');
  const [verifying, setVerifying] = useState<boolean>(true);
  const [authorized, setAuthorized] = useState<boolean>(false);
  const [notFound, setNotFound] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string>('');

  const [activeTab, setActiveTab] = useState<AdminTab>('pledges');
  const [searchQuery, setSearchQuery] = useState('');
  const [visibilityFilter, setVisibilityFilter] = useState<VisibilityFilter>('all');
  const [deleteTarget, setDeleteTarget] = useState<PledgeRecord | null>(null);
  const [deleteSessionOpen, setDeleteSessionOpen] = useState(false);

  // Export state
  const [downloadingFormat, setDownloadingFormat] = useState<string | null>(null);
  const [posterTheme, setPosterTheme] = useState<ThemeMode>('light');
  const [copiedId, setCopiedId] = useState(false);

  // Settings form state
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
  const [draftFields, setDraftFields] = useState<FieldsConfig | null>(null);
  const [draftBackground, setDraftBackground] = useState<ShowcaseBackground | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);

  const syncDraftFromSession = useCallback((s: SessionPublic) => {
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
    setDraftBackground(s.showcase_background);
    setDraftFields(s.fields_config);
    setPosterTheme(s.default_theme);
  }, []);

  const loadAdminData = useCallback(
    async (token: string) => {
      const [verifyRes, pledgesRes] = await Promise.all([
        fetch(withBasePath(`/api/sessions/${sessionId}/verify-admin`), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token }),
        }),
        fetch(withBasePath(`/api/sessions/${sessionId}/pledges?includeHidden=1`), {
          headers: { 'x-admin-token': token },
        }),
      ]);

      if (verifyRes.status === 404) {
        setNotFound(true);
        return false;
      }

      if (!verifyRes.ok) {
        return false;
      }

      const verifyData = await verifyRes.json();
      const loadedSession: SessionPublic = verifyData.session;
      setSession(loadedSession);
      setSeedColor(loadedSession.seed_color);
      syncDraftFromSession(loadedSession);

      if (pledgesRes.ok) {
        const pData = await pledgesRes.json();
        setPledges(Array.isArray(pData.pledges) ? pData.pledges : []);
      }

      try {
        window.sessionStorage.setItem(`wallwishes-admin-${sessionId}`, token);
      } catch {
        // Ignore storage errors
      }

      saveRecentSession({
        sessionId: loadedSession.id,
        title: loadedSession.title,
        seedColor: loadedSession.seed_color,
        adminToken: token,
        lastVisitedAt: new Date().toISOString(),
      });

      setAdminToken(token);
      setAuthorized(true);
      setAuthError('');
      return true;
    },
    [sessionId, setSeedColor, syncDraftFromSession]
  );

  // Initial auth check from URL query, sessionStorage, or recent sessions
  useEffect(() => {
    let active = true;
    async function init() {
      setVerifying(true);
      try {
        const urlToken = searchParams.get('token')?.trim();
        let candidate = urlToken || '';

        if (!candidate) {
          try {
            candidate = window.sessionStorage.getItem(`wallwishes-admin-${sessionId}`) || '';
          } catch {
            candidate = '';
          }
        }

        if (!candidate) {
          candidate =
            getRecentSessions().find((r) => r.sessionId === sessionId)?.adminToken || '';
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
          return;
        }

        const ok = await loadAdminData(candidate);
        if (active && !ok && urlToken) {
          setAuthError('The admin token in the link is invalid.');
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

  // Live SSE updates when authorized
  useEffect(() => {
    if (!authorized || !sessionId) return;
    const es = new EventSource(withBasePath(`/api/sessions/${sessionId}/events`));

    const onCreated = (ev: MessageEvent) => {
      try {
        const { pledge } = JSON.parse(ev.data) as { pledge: PledgeRecord };
        setPledges((prev) =>
          prev.some((p) => p.id === pledge.id) ? prev : [...prev, pledge]
        );
      } catch {
        // Ignore
      }
    };

    const onUpdated = (ev: MessageEvent) => {
      try {
        const { pledge } = JSON.parse(ev.data) as { pledge: PledgeRecord };
        setPledges((prev) => prev.map((p) => (p.id === pledge.id ? pledge : p)));
      } catch {
        // Ignore
      }
    };

    const onDeleted = (ev: MessageEvent) => {
      try {
        const { pledgeId } = JSON.parse(ev.data) as { pledgeId: string };
        setPledges((prev) => prev.filter((p) => p.id !== pledgeId));
      } catch {
        // Ignore
      }
    };

    const onSessionUpdated = (ev: MessageEvent) => {
      try {
        const { session: updated } = JSON.parse(ev.data) as { session: SessionPublic };
        if (updated) {
          setSession(updated);
          setSeedColor(updated.seed_color);
        }
      } catch {
        // Ignore
      }
    };

    es.addEventListener('pledge:created', onCreated);
    es.addEventListener('pledge:updated', onUpdated);
    es.addEventListener('pledge:deleted', onDeleted);
    es.addEventListener('session:updated', onSessionUpdated);

    return () => {
      es.removeEventListener('pledge:created', onCreated);
      es.removeEventListener('pledge:updated', onUpdated);
      es.removeEventListener('pledge:deleted', onDeleted);
      es.removeEventListener('session:updated', onSessionUpdated);
      es.close();
    };
  }, [authorized, sessionId, setSeedColor]);

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = tokenInput.trim();
    if (!raw) return;

    const parsed = parseSessionInput(raw);
    const extracted = parsed?.adminToken || raw;
    setVerifying(true);
    const ok = await loadAdminData(extracted);
    setVerifying(false);
    if (!ok) {
      setAuthError('Invalid admin key. Paste the exact Admin token or saved Admin URL.');
    }
  };

  const handleToggleVisibility = useCallback(
    async (pledge: PledgeRecord, nextVisible: boolean) => {
      const nextHidden = !nextVisible;
      try {
        const res = await fetch(
          withBasePath(`/api/sessions/${sessionId}/pledges/${pledge.id}`),
          {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              'x-admin-token': adminToken,
            },
            body: JSON.stringify({ is_hidden: nextHidden }),
          }
        );
        const data = await res.json();
        if (!res.ok) {
          void show(data.error || 'Failed to update visibility');
          return;
        }
        setPledges((prev) => prev.map((p) => (p.id === pledge.id ? data.pledge : p)));
        void show(nextHidden ? 'Hidden from showcase wall' : 'Visible on showcase wall');
      } catch {
        void show('Network error updating pledge');
      }
    },
    [sessionId, adminToken, show]
  );

  const handleSpotlight = useCallback(
    async (pledge: PledgeRecord) => {
      try {
        const res = await fetch(
          withBasePath(`/api/sessions/${sessionId}/pledges/${pledge.id}/spotlight`),
          {
            method: 'POST',
            headers: { 'x-admin-token': adminToken },
          }
        );
        if (!res.ok) {
          void show('Could not trigger spotlight');
          return;
        }
        void show(`Spotlighted ${pledge.name || 'pledge'} on the big screen`);
      } catch {
        void show('Network error triggering spotlight');
      }
    },
    [sessionId, adminToken, show]
  );

  const handleConfirmDeletePledge = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    try {
      const res = await fetch(
        withBasePath(`/api/sessions/${sessionId}/pledges/${target.id}`),
        {
          method: 'DELETE',
          headers: { 'x-admin-token': adminToken },
        }
      );
      if (!res.ok) {
        void show('Failed to delete pledge');
        return;
      }
      setPledges((prev) => prev.filter((p) => p.id !== target.id));
      void show(`Deleted pledge from ${target.name || 'unnamed signer'}`);
    } catch {
      void show('Network error deleting pledge');
    }
  };

  const handleDownloadExport = async (
    format: string,
    extraParams?: Record<string, string>
  ) => {
    setDownloadingFormat(format);
    try {
      const qs = new URLSearchParams({ format, ...extraParams });
      const res = await fetch(
        withBasePath(`/api/sessions/${sessionId}/export?${qs.toString()}`),
        {
          headers: { 'x-admin-token': adminToken },
        }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: 'Export failed' }));
        void show(err.error || 'Export failed');
        return;
      }

      const blob = await res.blob();
      const disposition = res.headers.get('Content-Disposition') || '';
      const match = disposition.match(/filename="([^"]+)"/);
      const filename = match?.[1] || `wallwishes-${sessionId}-${format}`;

      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objectUrl);
      void show(`Downloaded ${filename}`);
    } catch {
      void show('Network error generating export');
    } finally {
      setDownloadingFormat(null);
    }
  };

  const saveSessionSettings = async (patch: Partial<SessionPublic> & { archived?: boolean }, message: string) => {
    if (savingSettings) return;
    setSavingSettings(true);
    try {
      const res = await fetch(withBasePath(`/api/sessions/${sessionId}`), {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-token': adminToken,
        },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) {
        void show(data.error || 'Failed to save settings');
        return;
      }

      setSession(data.session);
      setSeedColor(data.session.seed_color);
      saveRecentSession({
        sessionId: data.session.id,
        title: data.session.title,
        seedColor: data.session.seed_color,
        adminToken,
        lastVisitedAt: new Date().toISOString(),
      });
      void show(message);
    } catch {
      void show('Network error saving settings');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftTitle.trim() || !draftFields) {
      void show('Event title is required');
      return;
    }

    void saveSessionSettings({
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
      fields_config: draftFields,
    }, 'Settings saved & pushed live to connected screens');
  };

  const handleDeleteSession = async () => {
    setDeleteSessionOpen(false);
    try {
      const res = await fetch(withBasePath(`/api/sessions/${sessionId}`), {
        method: 'DELETE',
        headers: { 'x-admin-token': adminToken },
      });
      if (!res.ok) {
        void show('Failed to delete session');
        return;
      }
      removeRecentSession(sessionId);
      try {
        window.sessionStorage.removeItem(`wallwishes-admin-${sessionId}`);
      } catch {
        // Ignore
      }
      router.push('/');
    } catch {
      void show('Network error deleting session');
    }
  };

  const filteredPledges = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return pledges
      .filter((p) => {
        if (visibilityFilter === 'visible' && p.is_hidden) return false;
        if (visibilityFilter === 'hidden' && !p.is_hidden) return false;
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          (p.organization?.toLowerCase().includes(q) ?? false) ||
          (p.email?.toLowerCase().includes(q) ?? false) ||
          (p.message?.toLowerCase().includes(q) ?? false)
        );
      })
      .slice()
      .reverse(); // Most recent first in Admin table
  }, [pledges, searchQuery, visibilityFilter]);

  const columns = useMemo(
    () => [
      columnHelper.display({
        id: 'signature',
        header: 'Signature',
        cell: (info) => {
          const p = info.row.original;
          return (
            <div className="flex h-14 w-32 items-center justify-center rounded-xl border border-[var(--md-sys-color-outline-variant)] bg-white p-1.5">
              <AnimatedSignature
                strokeData={p.signature_strokes}
                inkColor="#111827"
                className="h-full w-full"
              />
            </div>
          );
        },
      }),
      columnHelper.accessor('name', {
        header: 'Pledger',
        cell: (info) => {
          const p = info.row.original;
          return (
            <div className="min-w-[150px]">
              <div className="font-semibold text-[var(--md-sys-color-on-surface)]">
                {p.name || 'Unnamed pledge'}
              </div>
              {p.organization && (
                <div className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                  {p.organization}
                </div>
              )}
            </div>
          );
        },
      }),
      columnHelper.display({
        id: 'details',
        header: 'Contact & Note',
        cell: (info) => {
          const p = info.row.original;
          const hasAny = p.email || p.phone || p.message;
          if (!hasAny) {
            return (
              <span className="text-xs text-[var(--md-sys-color-on-surface-variant)] opacity-60">
                —
              </span>
            );
          }
          return (
            <div className="max-w-[240px] space-y-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {p.email && <div className="truncate">{p.email}</div>}
              {p.phone && <div className="truncate">{p.phone}</div>}
              {p.message && <div className="line-clamp-2 italic">“{p.message}”</div>}
            </div>
          );
        },
      }),
      columnHelper.accessor('created_at', {
        header: 'Submitted',
        cell: (info) => (
          <span className="whitespace-nowrap text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {new Date(info.getValue()).toLocaleString()}
          </span>
        ),
      }),
      columnHelper.display({
        id: 'visible',
        header: 'Live on Wall',
        cell: (info) => {
          const p = info.row.original;
          return (
            <div className="flex items-center gap-2">
              <Switch
                selected={!p.is_hidden}
                aria-label={`Show ${p.name || 'unnamed pledge'} on showcase wall`}
                onChange={(_ev, selected) => void handleToggleVisibility(p, selected)}
              />
              <span className="text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]">
                {p.is_hidden ? 'Hidden' : 'Live'}
              </span>
            </div>
          );
        },
      }),
      columnHelper.display({
        id: 'actions',
        header: 'Actions',
        cell: (info) => {
          const p = info.row.original;
          const svgUrl = withBasePath(
            `/api/sessions/${sessionId}/pledges/${p.id}/signature?format=svg&token=${encodeURIComponent(adminToken)}`
          );
          return (
            <div className="flex items-center gap-1">
              <Tooltip text="Spotlight on Big Screen">
                <IconButton
                  type="button"
                  variant="tonal"
                  size="xs"
                  aria-label={`Spotlight ${p.name || 'unnamed pledge'}`}
                  disabled={p.is_hidden}
                  onClick={() => void handleSpotlight(p)}
                  icon={<Sparkles className="h-3.5 w-3.5" />}
                />
              </Tooltip>

              <Tooltip text="Download SVG Signature">
                <a href={svgUrl} download>
                  <IconButton
                    type="button"
                    variant="standard"
                    size="xs"
                    aria-label={`Download ${p.name || 'unnamed pledge'} SVG`}
                    icon={<Download className="h-3.5 w-3.5" />}
                  />
                </a>
              </Tooltip>

              <Tooltip text="Delete Pledge">
                <IconButton
                  type="button"
                  variant="standard"
                  size="xs"
                  aria-label={`Delete ${p.name || 'unnamed pledge'}`}
                  onClick={() => setDeleteTarget(p)}
                  icon={<Trash2 className="h-3.5 w-3.5 text-[var(--md-sys-color-error)]" />}
                />
              </Tooltip>
            </div>
          );
        },
      }),
    ],
    [sessionId, adminToken, handleToggleVisibility, handleSpotlight]
  );

  const table = useReactTable({
    data: filteredPledges,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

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
          actions={<ThemeToggle variant="standard" />}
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

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const pledgeUrl = origin ? buildPublicUrl(origin, `/s/${session.id}/pledge`) : '';
  const showcaseUrl = origin ? buildPublicUrl(origin, `/s/${session.id}/showcase`) : '';
  const adminUrl = origin
    ? buildPublicUrl(origin, `/s/${session.id}/admin?token=${adminToken}`)
    : '';

  const visibleCount = pledges.filter((p) => !p.is_hidden).length;
  const hiddenCount = pledges.length - visibleCount;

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
            <span>{session.title}</span>
            <span className="rounded-full bg-[var(--md-sys-color-primary-container)] px-2.5 py-0.5 font-mono text-xs font-semibold text-[var(--md-sys-color-on-primary-container)]">
              {session.id}
            </span>
          </span>
        }
        subtitle={session.archived_at ? 'Organizer Admin Console · Archived' : 'Organizer Admin Console'}
        actions={
          <div className="flex items-center gap-2 pr-2">
            <Link href={`/s/${session.id}/pledge`} target="_blank">
              <Button type="button" variant="tonal" size="xs" startIcon={<PenTool className="h-3.5 w-3.5" />}>
                Kiosk
              </Button>
            </Link>
            <Link href={`/s/${session.id}/showcase`} target="_blank">
              <Button type="button" variant="outlined" size="xs" startIcon={<Monitor className="h-3.5 w-3.5" />}>
                Big Screen
              </Button>
            </Link>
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
                label={`Pledges (${pledges.length})`}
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
          <TabPanel value="pledges" className="pt-4">
            <div className="flex flex-col gap-5">
              {/* KPI Summary Row */}
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <Card variant="filled" className="rounded-3xl p-5">
                  <div className="text-xs font-semibold uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
                    Total Pledges
                  </div>
                  <div className="mt-1 font-brand text-3xl font-extrabold">
                    {pledges.length}
                  </div>
                </Card>
                <Card variant="filled" className="rounded-3xl p-5">
                  <div className="text-xs font-semibold uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
                    Live on Wall
                  </div>
                  <div className="mt-1 font-brand text-3xl font-extrabold text-[var(--md-sys-color-primary)]">
                    {visibleCount}
                  </div>
                </Card>
                <Card variant="filled" className="rounded-3xl p-5">
                  <div className="text-xs font-semibold uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
                    Hidden
                  </div>
                  <div className="mt-1 font-brand text-3xl font-extrabold">
                    {hiddenCount}
                  </div>
                </Card>
                <Card variant="filled" className="rounded-3xl p-5">
                  <div className="text-xs font-semibold uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
                    Maximum Wall Grid
                  </div>
                  <div className="mt-1 font-brand text-3xl font-extrabold">
                    {session.grid_columns} × {session.grid_rows}
                  </div>
                </Card>
              </div>

              {/* Search & Filter Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="w-full sm:max-w-xs">
                  <TextField
                    variant="outlined"
                    label="Search pledges"
                    placeholder="Name, organization, email…"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    startIcon={<Search className="h-4 w-4" />}
                  />
                </div>

                <ButtonGroup
                  variant="connected"
                  size="sm"
                  selectionMode="single"
                  selectionRequired
                  value={visibilityFilter}
                  onChange={(_ev, val) => {
                    if (val === 'all' || val === 'visible' || val === 'hidden') {
                      setVisibilityFilter(val);
                    }
                  }}
                  aria-label="Filter pledges by visibility"
                >
                  <Button type="button" value="all" variant="outlined" size="sm">
                    All ({pledges.length})
                  </Button>
                  <Button type="button" value="visible" variant="outlined" size="sm">
                    Live ({visibleCount})
                  </Button>
                  <Button type="button" value="hidden" variant="outlined" size="sm">
                    Hidden ({hiddenCount})
                  </Button>
                </ButtonGroup>
              </div>

              {/* TanStack Table */}
              <Card
                variant="outlined"
                className="overflow-hidden rounded-[24px] bg-[var(--md-sys-color-surface-container-low)]"
              >
                {filteredPledges.length === 0 ? (
                  <div className="p-12 text-center text-sm text-[var(--md-sys-color-on-surface-variant)]">
                    {pledges.length === 0
                      ? 'No pledges submitted yet. Open the Pledge Kiosk to collect your first signature.'
                      : 'No pledges match your current search/filter.'}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        {table.getHeaderGroups().map((hg) => (
                          <tr
                            key={hg.id}
                            className="border-b border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)]"
                          >
                            {hg.headers.map((header) => (
                              <th
                                key={header.id}
                                className="px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]"
                              >
                                {header.isPlaceholder
                                  ? null
                                  : flexRender(
                                      header.column.columnDef.header,
                                      header.getContext()
                                    )}
                              </th>
                            ))}
                          </tr>
                        ))}
                      </thead>
                      <tbody>
                        {table.getRowModel().rows.map((row) => (
                          <tr
                            key={row.id}
                            className="border-b border-[var(--md-sys-color-outline-variant)]/50 transition-colors hover:bg-[var(--md-sys-color-surface-container)]/50"
                          >
                            {row.getVisibleCells().map((cell) => (
                              <td key={cell.id} className="px-4 py-3 align-middle">
                                {flexRender(cell.column.columnDef.cell, cell.getContext())}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            </div>
          </TabPanel>

          {/* TAB 2: EXPORTS & WALL POSTER */}
          <TabPanel value="exports" className="pt-4">
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              <Card variant="outlined" className="flex flex-col justify-between gap-4 rounded-[24px] p-6 bg-[var(--md-sys-color-surface-container-low)]">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 font-brand text-lg font-bold">
                    <FileText className="h-5 w-5 text-[var(--md-sys-color-primary)]" />
                    <span>CSV Spreadsheet (.csv)</span>
                  </div>
                  <p className="text-sm text-[var(--md-sys-color-on-surface-variant)]">
                    UTF-8 spreadsheet of all {pledges.length} pledges including contact fields,
                    status, timestamps, and inline SVG markup.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="tonal"
                  disabled={downloadingFormat !== null}
                  onClick={() => void handleDownloadExport('csv')}
                  startIcon={<Download className="h-4 w-4" />}
                >
                  {downloadingFormat === 'csv' ? 'Preparing CSV…' : 'Download CSV'}
                </Button>
              </Card>

              <Card variant="outlined" className="flex flex-col justify-between gap-4 rounded-[24px] p-6 bg-[var(--md-sys-color-surface-container-low)]">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 font-brand text-lg font-bold">
                    <FileSpreadsheet className="h-5 w-5 text-[var(--md-sys-color-primary)]" />
                    <span>Excel Workbook (.xlsx)</span>
                  </div>
                  <p className="text-sm text-[var(--md-sys-color-on-surface-variant)]">
                    Clean formatted Excel workbook with a styled header bar, frozen columns, and a
                    Session Info summary tab.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outlined"
                    disabled={downloadingFormat !== null}
                    onClick={() => void handleDownloadExport('xlsx')}
                    startIcon={<Download className="h-4 w-4" />}
                  >
                    {downloadingFormat === 'xlsx' ? 'Building…' : 'Table Only (.xlsx)'}
                  </Button>
                  <Button
                    type="button"
                    variant="filled"
                    disabled={downloadingFormat !== null}
                    onClick={() => void handleDownloadExport('xlsx-images')}
                    startIcon={<ImageIcon className="h-4 w-4" />}
                  >
                    {downloadingFormat === 'xlsx-images'
                      ? 'Rendering Signatures…'
                      : 'With Embedded Signatures (.xlsx)'}
                  </Button>
                </div>
              </Card>

              <Card variant="outlined" className="flex flex-col justify-between gap-4 rounded-[24px] p-6 bg-[var(--md-sys-color-surface-container-low)]">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 font-brand text-lg font-bold">
                    <FileArchive className="h-5 w-5 text-[var(--md-sys-color-primary)]" />
                    <span>Complete Archive Bundle (.zip)</span>
                  </div>
                  <p className="text-sm text-[var(--md-sys-color-on-surface-variant)]">
                    Everything in one download: CSV, Excel with embedded signatures,{' '}
                    <span className="font-mono">session-info.json</span>, plus individual{' '}
                    <span className="font-mono">SVG</span> and <span className="font-mono">PNG</span>{' '}
                    files for every signature.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="filled"
                  disabled={downloadingFormat !== null}
                  onClick={() => void handleDownloadExport('zip')}
                  startIcon={<Download className="h-4 w-4" />}
                >
                  {downloadingFormat === 'zip' ? 'Packaging ZIP…' : 'Download Full ZIP Bundle'}
                </Button>
              </Card>

              <Card variant="outlined" className="flex flex-col justify-between gap-4 rounded-[24px] p-6 bg-[var(--md-sys-color-surface-container-low)]">
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-brand text-lg font-bold">
                      <Monitor className="h-5 w-5 text-[var(--md-sys-color-primary)]" />
                      <span>Pledge Wall Poster Snapshot</span>
                    </div>
                    <ButtonGroup
                      variant="connected"
                      size="xs"
                      selectionMode="single"
                      selectionRequired
                      value={posterTheme}
                      onChange={(_ev, val) => {
                        if (val === 'light' || val === 'dark') setPosterTheme(val);
                      }}
                      aria-label="Poster export theme"
                    >
                      <Button type="button" value="light" variant="outlined" size="xs">
                        Light
                      </Button>
                      <Button type="button" value="dark" variant="outlined" size="xs">
                        Dark
                      </Button>
                    </ButtonGroup>
                  </div>
                  <p className="text-sm text-[var(--md-sys-color-on-surface-variant)]">
                    Print-ready showcase wall layout of all {visibleCount} visible pledges in your
                    event colors.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="tonal"
                    disabled={downloadingFormat !== null}
                    onClick={() =>
                      void handleDownloadExport('poster-svg', { theme: posterTheme })
                    }
                    startIcon={<Download className="h-4 w-4" />}
                  >
                    {downloadingFormat === 'poster-svg' ? 'Building…' : 'Poster SVG'}
                  </Button>
                  <Button
                    type="button"
                    variant="tonal"
                    disabled={downloadingFormat !== null}
                    onClick={() =>
                      void handleDownloadExport('poster-png', { theme: posterTheme })
                    }
                    startIcon={<Download className="h-4 w-4" />}
                  >
                    {downloadingFormat === 'poster-png' ? 'Rendering 4K…' : 'Poster 4K PNG'}
                  </Button>
                  <Button
                    type="button"
                    variant="filled"
                    disabled={downloadingFormat !== null}
                    onClick={() =>
                      void handleDownloadExport('poster-pdf', { theme: posterTheme })
                    }
                    startIcon={<Download className="h-4 w-4" />}
                  >
                    {downloadingFormat === 'poster-pdf' ? 'Creating PDF…' : 'Poster PDF'}
                  </Button>
                </div>
              </Card>
            </div>
          </TabPanel>

          {/* TAB 3: SAVE & SHARE SESSION */}
          <TabPanel value="share" className="pt-4">
            <div className="flex flex-col gap-5">
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-[var(--md-sys-color-primary-container)] px-6 py-4 text-[var(--md-sys-color-on-primary-container)]">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider opacity-80">
                    Session ID (Save or Resume Anytime)
                  </div>
                  <div className="font-mono text-2xl font-extrabold tracking-widest">
                    {session.id}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outlined"
                    size="sm"
                    onClick={async () => {
                      await navigator.clipboard.writeText(session.id);
                      setCopiedId(true);
                      void show('Session ID copied');
                      setTimeout(() => setCopiedId(false), 1800);
                    }}
                    startIcon={
                      copiedId ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />
                    }
                  >
                    {copiedId ? 'Copied ID' : 'Copy ID'}
                  </Button>
                  <Button
                    type="button"
                    variant="filled"
                    size="sm"
                    onClick={() => {
                      if (origin) {
                        void downloadSessionAccessCardPng(session, origin, adminToken);
                        void show('Session access card downloaded');
                      }
                    }}
                    startIcon={<Download className="h-4 w-4" />}
                  >
                    Save Access Card (PNG)
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
                <QrCodeCard
                  title="Pledge Kiosk"
                  description="Open on touch stands or scan on guest phones"
                  url={pledgeUrl}
                  filename={`wallwishes-${session.id}-kiosk-qr.png`}
                  badge="Public"
                />
                <QrCodeCard
                  title="Big Screen Showcase"
                  description="Open fullscreen on the event LED wall or projector"
                  url={showcaseUrl}
                  filename={`wallwishes-${session.id}-showcase-qr.png`}
                  badge="Public"
                />
                <QrCodeCard
                  title="Admin Console"
                  description="Bookmark or scan to reopen moderation & exports"
                  url={adminUrl}
                  filename={`wallwishes-${session.id}-admin-qr.png`}
                  badge="Private"
                  accentWarning="Keep this private — contains your Admin key."
                />
              </div>
            </div>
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
          <TabPanel value="settings" className="pt-4">
            {draftFields && (
              <form onSubmit={handleSaveSettings} className="flex flex-col gap-6">
                <Card
                  variant="outlined"
                  className="flex flex-col gap-5 rounded-[24px] p-6 bg-[var(--md-sys-color-surface-container-low)]"
                >
                  <h2 className="font-brand text-xl font-bold">Branding &amp; Theme</h2>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <TextField
                      variant="outlined"
                      label="Event Title"
                      required
                      value={draftTitle}
                      onChange={(e) => setDraftTitle(e.target.value)}
                    />
                    <TextField
                      variant="outlined"
                      label="Host / Subtitle"
                      value={draftSubtitle}
                      onChange={(e) => setDraftSubtitle(e.target.value)}
                    />
                  </div>

                  <TextField
                    variant="outlined"
                    label="Pledge Statement"
                    multiline
                    rows={2}
                    value={draftStatement}
                    onChange={(e) => setDraftStatement(e.target.value)}
                  />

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
                        min={2}
                        max={8}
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
                        min={1}
                        max={6}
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
                        min={4}
                        max={60}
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
                        min={2}
                        max={15}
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
                        min={2}
                        max={30}
                        step={1}
                        value={draftResetSeconds}
                        onChange={(_ev, val) => setDraftResetSeconds(Number(val))}
                      />
                    </div>
                  </div>
                </Card>

                <Card
                  variant="outlined"
                  className="flex flex-col gap-4 rounded-[24px] p-6 bg-[var(--md-sys-color-surface-container-low)]"
                >
                  <h2 className="font-brand text-xl font-bold">Intake Form Fields</h2>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {(
                      ['organization', 'email', 'phone', 'message'] as Array<keyof FieldsConfig>
                    ).map((key) => {
                      const field = draftFields[key];
                      return (
                        <div
                          key={key}
                          className="flex flex-col gap-3 rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] p-4"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-bold capitalize">{key} Field</span>
                            <div className="flex items-center gap-4">
                              <label className="flex items-center gap-2 text-xs">
                                <span>Enabled</span>
                                <Switch
                                  selected={field.enabled}
                                  onChange={(_ev, v) => updateFieldConfig(key, { enabled: v })}
                                />
                              </label>
                              <label className="flex items-center gap-2 text-xs">
                                <span>Required</span>
                                <Switch
                                  selected={field.required}
                                  disabled={!field.enabled}
                                  onChange={(_ev, v) => updateFieldConfig(key, { required: v })}
                                />
                              </label>
                            </div>
                          </div>
                          <TextField
                            variant="outlined"
                            label="Field Label"
                            disabled={!field.enabled}
                            value={field.label}
                            onChange={(e) => updateFieldConfig(key, { label: e.target.value })}
                          />
                        </div>
                      );
                    })}
                  </div>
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
        </TabContext>
      </main>

      {/* Delete Single Pledge Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Pledge?"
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
          Permanently remove <strong>{deleteTarget?.name || 'this pledge'}</strong> and its signature from this
          pledge wall?
        </p>
      </Dialog>

      {/* Delete Entire Session Confirmation Dialog */}
      <Dialog
        open={deleteSessionOpen}
        onClose={() => setDeleteSessionOpen(false)}
        title="Delete Entire Session?"
        actions={
          <>
            <Button type="button" variant="text" onClick={() => setDeleteSessionOpen(false)}>
              Cancel
            </Button>
            <Button type="button" variant="filled" onClick={handleDeleteSession}>
              Delete Session
            </Button>
          </>
        }
      >
        <p className="text-sm">
          This permanently deletes <strong>{session.title}</strong> and all {pledges.length}{' '}
          recorded pledges. Export a ZIP or Excel backup first if you want to keep the records.
        </p>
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
