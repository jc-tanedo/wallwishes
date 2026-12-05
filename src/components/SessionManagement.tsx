'use client';

import { useRef, useState, type ChangeEvent } from 'react';
import { Button, Card, Dialog, useSnackbar } from 'm3-expressive-react';
import { Archive, ArchiveRestore, Download, KeyRound, RefreshCw, Shield, Upload } from 'lucide-react';
import Link from 'next/link';
import type { SessionAdmin, SessionSummary } from '@/lib/types';
import { withBasePath } from '@/lib/url';

interface SessionManagementProps {
  sessions: SessionSummary[];
  onRefresh: () => Promise<void>;
  onImport: (created: { session: SessionAdmin; adminToken: string }) => void;
}

const endpoint = '/api/dashboard/sessions';

async function requireSuccess(response: Response, fallback: string) {
  if (response.ok) return;
  const data = await response.json().catch(() => null);
  throw new Error(data?.error || fallback);
}

export function SessionManagement({ sessions, onRefresh, onImport }: SessionManagementProps) {
  const { show } = useSnackbar();
  const fileInput = useRef<HTMLInputElement>(null);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [rotateTarget, setRotateTarget] = useState<SessionSummary | null>(null);

  const searchTerm = search.trim().toLowerCase();
  const visible = sessions.filter((session) =>
    (filter === 'all' || (filter === 'archived' ? session.archived_at : !session.archived_at)) &&
    (session.title.toLowerCase().includes(searchTerm) || session.id.toLowerCase().includes(searchTerm))
  );

  const withStatus = async (action: string, operation: () => Promise<void>) => {
    setBusy(action);
    try {
      await operation();
    } catch (error) {
      void show(error instanceof Error ? error.message : 'The request failed');
    } finally {
      setBusy(null);
    }
  };

  const setArchived = (session: SessionSummary) => withStatus(session.id, async () => {
    const archived = !session.archived_at;
    const response = await fetch(withBasePath(endpoint), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: session.id, archived }),
    });
    await requireSuccess(response, 'Could not change archive status');
    await onRefresh();
    void show(archived ? 'Session archived' : 'Session accepting pledges again');
  });

  const exportBackup = (session: SessionSummary) => withStatus(session.id, async () => {
    const response = await fetch(withBasePath(`${endpoint}/${encodeURIComponent(session.id)}/backup`));
    await requireSuccess(response, 'Could not export the backup');
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement('a');
    link.href = url;
    link.download = `wallwishes-${session.id}-backup.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  const importBackup = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    void withStatus('import', async () => {
      const response = await fetch(withBasePath(endpoint), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: file,
      });
      await requireSuccess(response, 'Could not load the backup');
      onImport(await response.json());
      await onRefresh();
      void show('Backup loaded as a new session');
    });
  };

  const handleConfirmRotateToken = () => {
    const target = rotateTarget;
    if (!target) return;
    setRotateTarget(null);
    void withStatus(`rotate:${target.id}`, async () => {
      const response = await fetch(
        withBasePath(`${endpoint}/${encodeURIComponent(target.id)}/rotate-token`),
        { method: 'POST' }
      );
      await requireSuccess(response, 'Could not reset admin key');
      const rotated = (await response.json()) as { session: SessionAdmin; adminToken: string };
      onImport(rotated);
      void show('New admin key generated — previous key invalidated');
    });
  };

  return (
    <Card variant="outlined" className="flex flex-col gap-5 rounded-[28px] p-5 sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-brand text-2xl font-bold">Manage sessions</h1>
          <p className="mt-1 text-sm text-[var(--md-sys-color-on-surface-variant)]">
            Archived sessions stop accepting pledges. Loading a backup creates a new session.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input ref={fileInput} type="file" accept=".json,application/json" hidden onChange={importBackup} />
          <Button type="button" variant="tonal" disabled={Boolean(busy)} onClick={() => fileInput.current?.click()} startIcon={<Upload className="h-4 w-4" />}>
            {busy === 'import' ? 'Loading…' : 'Load backup'}
          </Button>
          <Button type="button" variant="outlined" disabled={Boolean(busy)} onClick={() => void withStatus('refresh', onRefresh)} startIcon={<RefreshCw className="h-4 w-4" />}>
            Refresh
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <input
          type="search"
          aria-label="Search sessions"
          placeholder="Search title or session ID"
          className="min-w-0 flex-1 rounded-xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface)] px-3 py-2"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <select
          aria-label="Filter session status"
          className="rounded-xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface)] px-3 py-2"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
        >
          <option value="all">All sessions</option>
          <option value="active">Active</option>
          <option value="archived">Archived</option>
        </select>
      </div>

      {visible.length === 0 ? (
        <p className="py-4 text-sm text-[var(--md-sys-color-on-surface-variant)]">No matching sessions.</p>
      ) : (
        <ul className="divide-y divide-[var(--md-sys-color-outline-variant)]">
          {visible.map((session) => (
            <li key={session.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <Link href={`/s/${session.id}/showcase`} target="_blank" rel="noopener noreferrer" className="break-words font-semibold hover:underline">
                  {session.title}
                </Link>
                <div className="flex flex-wrap gap-x-3 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                  <span className="font-mono">{session.id}</span>
                  <span>{session.archived_at ? 'Archived' : 'Active'}</span>
                  <span>{session.pledge_count} {session.pledge_count === 1 ? 'pledge' : 'pledges'}</span>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link href={`/s/${session.id}/admin`} target="_blank" rel="noopener noreferrer">
                  <Button
                    type="button"
                    variant="filled"
                    size="xs"
                    disabled={Boolean(busy)}
                    aria-label={`Open Admin Console for ${session.title}`}
                    startIcon={<Shield className="h-3.5 w-3.5" />}
                  >
                    Open Admin
                  </Button>
                </Link>
                <Button
                  type="button"
                  variant="outlined"
                  size="xs"
                  disabled={Boolean(busy)}
                  aria-label={`Reset admin key for ${session.title}`}
                  onClick={() => setRotateTarget(session)}
                  startIcon={<KeyRound className="h-3.5 w-3.5" />}
                >
                  Reset admin key
                </Button>
                <Button
                  type="button"
                  variant="outlined"
                  size="xs"
                  disabled={Boolean(busy)}
                  aria-label={`Export backup for ${session.title}`}
                  onClick={() => void exportBackup(session)}
                  startIcon={<Download className="h-3.5 w-3.5" />}
                >
                  Export backup
                </Button>
                <Button
                  type="button"
                  variant="tonal"
                  size="xs"
                  disabled={Boolean(busy)}
                  aria-label={`${session.archived_at ? 'Unarchive' : 'Archive'} ${session.title}`}
                  onClick={() => void setArchived(session)}
                  startIcon={session.archived_at ? <ArchiveRestore className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
                >
                  {session.archived_at ? 'Unarchive' : 'Archive'}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Dialog
        open={Boolean(rotateTarget)}
        onClose={() => setRotateTarget(null)}
        title="Reset Admin Key?"
        actions={
          <>
            <Button type="button" variant="text" onClick={() => setRotateTarget(null)}>
              Cancel
            </Button>
            <Button type="button" variant="filled" onClick={handleConfirmRotateToken}>
              Reset Admin Key
            </Button>
          </>
        }
      >
        <p className="text-sm">
          Generating a new Admin Console link for <strong>{rotateTarget?.title}</strong> will
          immediately invalidate the previous admin key. Public Kiosk and Showcase URLs stay the
          same.
        </p>
      </Dialog>
    </Card>
  );
}
