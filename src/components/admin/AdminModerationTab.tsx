'use client';

import { useMemo, useState } from 'react';
import { Button, ButtonGroup, Card, IconButton, Switch, TabPanel, TextField, Tooltip } from 'm3-expressive-react';
import { createColumnHelper, flexRender, getCoreRowModel, useReactTable } from '@tanstack/react-table';
import { Check, Clock, Download, Search, Sparkles, Trash2, X } from 'lucide-react';
import { AnimatedSignature } from '@/components/AnimatedSignature';
import { ReviewCard } from '@/components/ReviewReveal';
import { countSessionPledges, isVisiblePledge, type PledgeRecord } from '@/lib/types';

type VisibilityFilter = 'all' | 'pending' | 'visible' | 'hidden';
const columnHelper = createColumnHelper<PledgeRecord>();

export function AdminModerationTab({
  pledges, requireModeration, grid, submissionType = 'illustration', handleToggleVisibility, handleModerate, handleSpotlight, downloadSignature, setDeleteTarget,
}: {
  pledges: PledgeRecord[];
  requireModeration: boolean;
  grid: { grid_columns: number; grid_rows: number };
  submissionType?: 'illustration' | 'textarea';
  handleToggleVisibility(pledge: PledgeRecord, visible: boolean): Promise<void>;
  handleModerate(pledge: PledgeRecord, status: 'approved' | 'rejected'): Promise<void>;
  handleSpotlight(pledge: PledgeRecord): Promise<void>;
  downloadSignature(pledgeId: string): Promise<void>;
  setDeleteTarget(pledge: PledgeRecord): void;
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [visibilityFilter, setVisibilityFilter] = useState<VisibilityFilter>('all');

  const filteredPledges = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return pledges
      .filter((p) => {
        if (visibilityFilter === 'pending' && p.moderation_status !== 'pending') return false;
        if (
          visibilityFilter === 'visible' &&
          !isVisiblePledge(p)
        ) {
          return false;
        }
        if (
          visibilityFilter === 'hidden' &&
          !(p.moderation_status !== 'pending' && p.is_hidden)
        ) {
          return false;
        }
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          (p.organization?.toLowerCase().includes(q) ?? false) ||
          (p.email?.toLowerCase().includes(q) ?? false) ||
          (p.message?.toLowerCase().includes(q) ?? false) ||
          (p.review_text?.toLowerCase().includes(q) ?? false)
        );
      })
      .slice()
      .reverse(); // Most recent first in Admin table
  }, [pledges, searchQuery, visibilityFilter]);

  const columns = useMemo(
    () => [
      columnHelper.display({
        id: 'signature',
        header: submissionType === 'textarea' ? 'Review' : 'Signature',
        cell: (info) => {
          const p = info.row.original;
          return submissionType === 'textarea'
            ? <div className="w-56"><ReviewCard text={p.review_text ?? ''} rating={p.rating} className="text-xs shadow-none" /></div>
            : <div className="flex h-14 w-32 items-center justify-center rounded-xl border border-[var(--md-sys-color-outline-variant)] bg-white p-1.5"><AnimatedSignature strokeData={p.signature_strokes} inkColor="#111827" className="h-full w-full" /></div>;
        },
      }),
      columnHelper.accessor('name', {
        header: submissionType === 'textarea' ? 'Reviewer' : 'Pledger',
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
        header: submissionType === 'textarea' ? 'Contact & Extra Note' : 'Contact & Note',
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
          const statusLabel =
            p.moderation_status === 'pending'
              ? 'Pending'
              : p.moderation_status === 'rejected'
                ? 'Rejected'
                : p.is_hidden
                  ? 'Hidden'
                  : 'Live';
          return (
            <div className="flex items-center gap-2">
              <Switch
                selected={isVisiblePledge(p)}
                aria-label={`Show ${p.name || 'unnamed pledge'} on showcase wall`}
                onChange={(_ev, selected) => void handleToggleVisibility(p, selected)}
              />
              <span className="text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]">
                {statusLabel}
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
          return (
            <div className="flex items-center gap-1">
              {p.moderation_status === 'pending' && (
                <>
                  <Tooltip text="Approve & Show Live">
                    <IconButton
                      type="button"
                      variant="filled"
                      size="xs"
                      aria-label={`Approve ${p.name || 'unnamed pledge'}`}
                      onClick={() => void handleModerate(p, 'approved')}
                      icon={<Check className="h-3.5 w-3.5" />}
                    />
                  </Tooltip>
                  <Tooltip text="Reject Pledge">
                    <IconButton
                      type="button"
                      variant="outlined"
                      size="xs"
                      aria-label={`Reject ${p.name || 'unnamed pledge'}`}
                      onClick={() => void handleModerate(p, 'rejected')}
                      icon={<X className="h-3.5 w-3.5" />}
                    />
                  </Tooltip>
                </>
              )}

              <Tooltip text="Spotlight on Big Screen">
                <IconButton
                  type="button"
                  variant="tonal"
                  size="xs"
                  aria-label={`Spotlight ${p.name || 'unnamed pledge'}`}
                  disabled={!isVisiblePledge(p)}
                  onClick={() => void handleSpotlight(p)}
                  icon={<Sparkles className="h-3.5 w-3.5" />}
                />
              </Tooltip>

              <Tooltip text="Download SVG Signature">
                <IconButton
                  type="button"
                  variant="standard"
                  size="xs"
                  aria-label={`Download ${p.name || 'unnamed pledge'} SVG`}
                  onClick={() => void downloadSignature(p.id)}
                  icon={<Download className="h-3.5 w-3.5" />}
                />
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
    [submissionType, handleToggleVisibility, handleModerate, handleSpotlight, setDeleteTarget]
  );

  const table = useReactTable({
    data: filteredPledges,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  const pendingPledges = pledges.filter((p) => p.moderation_status === 'pending');
  const { visible: visibleCount, hidden: hiddenCount } = countSessionPledges(pledges);

  return (
  <TabPanel value="pledges" className="pt-4">
    <div className="flex flex-col gap-5">
      {/* KPI Summary Row */}
      <div
        className={[
          'grid grid-cols-2 gap-4',
          requireModeration || pendingPledges.length > 0
            ? 'lg:grid-cols-5'
            : 'lg:grid-cols-4',
        ].join(' ')}
      >
        <Card variant="filled" className="rounded-3xl p-5">
          <div className="text-xs font-semibold uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
            Total Pledges
          </div>
          <div className="mt-1 font-brand text-3xl font-extrabold">
            {pledges.length}
          </div>
        </Card>
        {(requireModeration || pendingPledges.length > 0) && (
          <Card variant="filled" className="rounded-3xl p-5 ring-2 ring-[var(--md-sys-color-primary)]/30">
            <div className="text-xs font-semibold uppercase tracking-wider text-[var(--md-sys-color-primary)]">
              Pending Approval
            </div>
            <div className="mt-1 font-brand text-3xl font-extrabold text-[var(--md-sys-color-primary)]">
              {pendingPledges.length}
            </div>
          </Card>
        )}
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
            {grid.grid_columns} × {grid.grid_rows}
          </div>
        </Card>
      </div>

      {/* Pre-Moderation Approval Queue */}
      {pendingPledges.length > 0 && (
        <Card
          variant="outlined"
          className="flex flex-col gap-4 rounded-[24px] border-[var(--md-sys-color-primary)]/40 bg-[var(--md-sys-color-primary-container)]/25 p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Clock className="h-5 w-5 text-[var(--md-sys-color-primary)]" />
              <div>
                <h2 className="font-brand text-lg font-bold">
                  Approval Queue ({pendingPledges.length})
                </h2>
                <p className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                  Review new {submissionType === 'textarea' ? 'reviews' : 'signatures'} before they spotlight on the big screen wall.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {pendingPledges.map((pending) => (
              <div
                key={pending.id}
                className="flex flex-col justify-between gap-3 rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] p-4"
              >
                <div className="space-y-2.5">
                  {submissionType === 'textarea'
                    ? <ReviewCard text={pending.review_text ?? ''} rating={pending.rating} className="text-sm shadow-none" />
                    : <div className="flex h-24 w-full items-center justify-center rounded-xl border border-[var(--md-sys-color-outline-variant)] bg-white p-2"><AnimatedSignature strokeData={pending.signature_strokes} inkColor="#111827" className="h-full w-full" /></div>}
                  <div>
                    <div className="truncate font-semibold text-[var(--md-sys-color-on-surface)]">
                      {pending.name || 'Unnamed pledge'}
                    </div>
                    {pending.organization && (
                      <div className="truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">
                        {pending.organization}
                      </div>
                    )}
                    {pending.message && (
                      <p className="mt-1 line-clamp-2 text-xs italic text-[var(--md-sys-color-on-surface-variant)]">
                        “{pending.message}”
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="filled"
                    size="xs"
                    className="flex-1"
                    onClick={() => void handleModerate(pending, 'approved')}
                    startIcon={<Check className="h-3.5 w-3.5" />}
                  >
                    Approve &amp; Show Live
                  </Button>
                  <Button
                    type="button"
                    variant="outlined"
                    size="xs"
                    onClick={() => void handleModerate(pending, 'rejected')}
                    startIcon={<X className="h-3.5 w-3.5" />}
                  >
                    Reject
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Search & Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="w-full sm:max-w-xs">
          <TextField
            variant="outlined"
            label={submissionType === 'textarea' ? 'Search reviews' : 'Search pledges'}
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
            if (
              val === 'all' ||
              val === 'pending' ||
              val === 'visible' ||
              val === 'hidden'
            ) {
              setVisibilityFilter(val);
            }
          }}
          aria-label={`Filter ${submissionType === 'textarea' ? 'reviews' : 'pledges'} by visibility`}
        >
          <Button type="button" value="all" variant="outlined" size="sm">
            All ({pledges.length})
          </Button>
          {(requireModeration || pendingPledges.length > 0) && (
            <Button type="button" value="pending" variant="outlined" size="sm">
              Pending ({pendingPledges.length})
            </Button>
          )}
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
              ? `No submissions yet. Open the guest Kiosk to collect your first ${submissionType === 'textarea' ? 'review' : 'signature'}.`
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
  );
}
