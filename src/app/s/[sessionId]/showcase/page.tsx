'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button, IconButton, LoadingIndicator, Tooltip } from 'm3-expressive-react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  QrCode,
  Sparkles,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import QRCode from 'qrcode';
import { AnimatedSignature } from '@/components/AnimatedSignature';
import { useAppTheme } from '@/components/AppThemeProvider';
import { ThemeToggle } from '@/components/ThemeToggle';
import { ShowcaseBackgroundLayer } from '@/components/ShowcaseBackgroundLayer';
import { saveRecentSession } from '@/lib/recent-sessions';
import type { PledgeRecord, SessionPublic } from '@/lib/types';
import { buildPublicUrl, withBasePath } from '@/lib/url';

function measureSignature(container: HTMLElement | null | undefined) {
  const svg = container?.querySelector('svg');
  const matrix = svg?.getScreenCTM();
  const viewBox = svg?.viewBox.baseVal;
  const path = svg?.querySelector('path');
  if (!matrix || !viewBox || !path || matrix.a <= 0 || matrix.d <= 0) return null;

  // Measure the fitted viewBox so the landing also matches signatures in non-square tiles.
  const origin = new DOMPoint(viewBox.x, viewBox.y).matrixTransform(matrix);
  return {
    x: origin.x,
    y: origin.y,
    width: viewBox.width * matrix.a,
    height: viewBox.height * matrix.d,
    ink: getComputedStyle(path).fill,
  };
}

type SignaturePosition = NonNullable<ReturnType<typeof measureSignature>>;

interface ShowcaseGrid {
  cols: number;
  rows: number;
  pledgeCount: number;
}

interface SpotlightLanding {
  grid: ShowcaseGrid;
  pledge: PledgeRecord;
  from: SignaturePosition;
  to: SignaturePosition;
}

export default function ShowcaseWallPage() {
  const params = useParams<{ sessionId: string }>();
  const sessionId = params.sessionId;
  const { mode, setMode, setSeedColor } = useAppTheme();
  const reduceMotion = useReducedMotion();

  const [session, setSession] = useState<SessionPublic | null>(null);
  const [pledges, setPledges] = useState<PledgeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [currentPage, setCurrentPage] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [showQrBadge, setShowQrBadge] = useState(false);
  const [kioskQrUrl, setKioskQrUrl] = useState<string>('');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<
    'connecting' | 'live' | 'reconnecting'
  >('connecting');

  // Spotlight FIFO queue
  const [spotlightQueue, setSpotlightQueue] = useState<PledgeRecord[]>([]);
  const [activeSpotlight, setActiveSpotlight] = useState<PledgeRecord | null>(null);
  const [landing, setLanding] = useState<SpotlightLanding | null>(null);
  const spotlightSignatureRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const gridLayoutRef = useRef<ShowcaseGrid>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);

  // Auto-hiding floating HUD
  const [hudVisible, setHudVisible] = useState(true);
  const hudTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const revealHud = useCallback(() => {
    setHudVisible(true);
    if (hudTimerRef.current) clearTimeout(hudTimerRef.current);
    hudTimerRef.current = setTimeout(() => {
      setHudVisible(false);
    }, 3200);
  }, []);

  useEffect(() => {
    revealHud();
    return () => {
      if (hudTimerRef.current) clearTimeout(hudTimerRef.current);
    };
  }, [revealHud]);

  const fetchInitialState = useCallback(async () => {
    try {
      const [sessRes, pledgesRes] = await Promise.all([
        fetch(withBasePath(`/api/sessions/${sessionId}`)),
        fetch(withBasePath(`/api/sessions/${sessionId}/pledges`)),
      ]);

      if (sessRes.status === 404) {
        setNotFound(true);
        setLoading(false);
        return;
      }

      const sessJson = await sessRes.json();
      const pledgesJson = await pledgesRes.json();

      if (sessRes.ok && sessJson.session) {
        const loaded: SessionPublic = sessJson.session;
        setSession(loaded);
        setSeedColor(loaded.seed_color);
        try {
          if (!window.localStorage.getItem('wallwishes-theme-mode')) {
            setMode(loaded.default_theme, false);
          }
        } catch {
          setMode(loaded.default_theme, false);
        }
        saveRecentSession({
          sessionId: loaded.id,
          title: loaded.title,
          seedColor: loaded.seed_color,
          lastVisitedAt: new Date().toISOString(),
        });
      }

      if (pledgesRes.ok && Array.isArray(pledgesJson.pledges)) {
        setPledges(pledgesJson.pledges);
      }
    } catch {
      // Keep retrying on reconnect/interval
    } finally {
      setLoading(false);
    }
  }, [sessionId, setMode, setSeedColor]);

  useEffect(() => {
    void fetchInitialState();
  }, [fetchInitialState]);

  // Generate Kiosk QR when needed
  useEffect(() => {
    if (!session || typeof window === 'undefined') return;
    const pledgeUrl = buildPublicUrl(window.location.origin, `/s/${session.id}/pledge`);
    QRCode.toDataURL(pledgeUrl, {
      width: 240,
      margin: 1,
      color: { dark: '#111827', light: '#FFFFFF' },
    })
      .then(setKioskQrUrl)
      .catch(() => {});
  }, [session]);

  // SSE subscription + periodic 30s fallback resync
  useEffect(() => {
    if (!sessionId) return;
    let hasConnectedOnce = false;
    const es = new EventSource(withBasePath(`/api/sessions/${sessionId}/events`));

    es.onopen = () => {
      setConnectionStatus('live');
      if (hasConnectedOnce) {
        void fetchInitialState();
      }
      hasConnectedOnce = true;
    };

    es.onerror = () => {
      setConnectionStatus('reconnecting');
    };

    const onCreated = (ev: MessageEvent) => {
      try {
        const { pledge } = JSON.parse(ev.data) as { pledge: PledgeRecord };
        if (!pledge || pledge.is_hidden) return;

        setPledges((prev) => prev.some((p) => p.id === pledge.id) ? prev : [...prev, pledge]);

        setSpotlightQueue((q) => [...q, pledge]);
      } catch {
        // Ignore malformed event
      }
    };

    const onUpdated = (ev: MessageEvent) => {
      try {
        const { pledge } = JSON.parse(ev.data) as { pledge: PledgeRecord };
        if (!pledge) return;
        if (pledge.is_hidden) {
          setSpotlightQueue((q) => q.filter((p) => p.id !== pledge.id));
          setActiveSpotlight((curr) => (curr?.id === pledge.id ? null : curr));
          setLanding((curr) => (curr?.pledge.id === pledge.id ? null : curr));
        }
        setPledges((prev) => {
          const without = prev.filter((p) => p.id !== pledge.id);
          if (pledge.is_hidden) return without;
          return [...without, pledge].sort((a, b) =>
            a.created_at.localeCompare(b.created_at)
          );
        });
      } catch {
        // Ignore
      }
    };

    const onDeleted = (ev: MessageEvent) => {
      try {
        const { pledgeId } = JSON.parse(ev.data) as { pledgeId: string };
        setSpotlightQueue((q) => q.filter((p) => p.id !== pledgeId));
        setActiveSpotlight((curr) => (curr?.id === pledgeId ? null : curr));
        setLanding((curr) => (curr?.pledge.id === pledgeId ? null : curr));
        setPledges((prev) => prev.filter((p) => p.id !== pledgeId));
      } catch {
        // Ignore
      }
    };

    const onSpotlight = (ev: MessageEvent) => {
      try {
        const { pledge } = JSON.parse(ev.data) as { pledge: PledgeRecord };
        if (!pledge) return;
        setSpotlightQueue((q) => [...q, pledge]);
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
    es.addEventListener('pledge:spotlight', onSpotlight);
    es.addEventListener('session:updated', onSessionUpdated);

    const resyncTimer = setInterval(() => {
      void fetchInitialState();
    }, 30_000);

    return () => {
      clearInterval(resyncTimer);
      es.removeEventListener('pledge:created', onCreated);
      es.removeEventListener('pledge:updated', onUpdated);
      es.removeEventListener('pledge:deleted', onDeleted);
      es.removeEventListener('pledge:spotlight', onSpotlight);
      es.removeEventListener('session:updated', onSessionUpdated);
      es.close();
    };
  }, [sessionId, fetchInitialState, setSeedColor]);

  const maxColumns = Math.max(2, Math.min(8, session?.grid_columns ?? 5));
  const configuredRows = Math.max(1, Math.min(6, session?.grid_rows ?? 3));
  // Hold the landing tile in place if more pledges arrive during the animation.
  const grid: ShowcaseGrid = landing?.grid ?? {
    cols: Math.min(maxColumns, Math.max(2, Math.ceil(pledges.length / configuredRows))),
    rows: configuredRows,
    pledgeCount: pledges.length,
  };
  gridLayoutRef.current = grid;
  const { cols, rows, pledgeCount } = grid;
  const perPage = cols * rows;
  const spotlightSeconds = session?.spotlight_seconds ?? 5;
  const spotlightInProgress = Boolean(activeSpotlight || landing);
  const activePledgeId = activeSpotlight?.id;
  const spotlightIndex = activePledgeId
    ? pledges.findIndex((pledge) => pledge.id === activePledgeId)
    : -1;

  useEffect(() => {
    if (spotlightInProgress || spotlightQueue.length === 0) return;

    const [next, ...rest] = spotlightQueue;
    setSpotlightQueue(rest);
    setHighlightedId(null);
    setActiveSpotlight(next);
  }, [spotlightInProgress, spotlightQueue]);

  useEffect(() => {
    if (spotlightIndex >= 0) setCurrentPage(Math.floor(spotlightIndex / perPage));
  }, [spotlightIndex, perPage]);

  // Keep the dismissal timer in sync with the progress bar and independent of queue arrivals.
  useEffect(() => {
    if (!activeSpotlight) return;

    const timer = setTimeout(() => {
      const selector = `[data-signature-id="${CSS.escape(activeSpotlight.id)}"]`;
      const tile = gridRef.current?.querySelector<HTMLElement>(selector);
      const from = reduceMotion ? null : measureSignature(spotlightSignatureRef.current);
      const to = from ? measureSignature(tile) : null;
      const grid = gridLayoutRef.current;
      if (from && to && grid) {
        setLanding({ pledge: activeSpotlight, from, to, grid });
      } else {
        setHighlightedId(activeSpotlight.id);
      }
      setActiveSpotlight(null);
    }, spotlightSeconds * 1000);

    return () => clearTimeout(timer);
  }, [activeSpotlight, reduceMotion, spotlightSeconds]);

  useEffect(() => {
    if (!highlightedId) return;
    const t = setTimeout(() => setHighlightedId(null), 3500);
    return () => clearTimeout(t);
  }, [highlightedId]);

  const totalPages = Math.max(1, Math.ceil(pledgeCount / perPage));
  const safePage = Math.min(currentPage, totalPages - 1);

  const visibleSlice = useMemo(() => {
    const start = safePage * perPage;
    return pledges.slice(start, start + perPage);
  }, [pledges, safePage, perPage]);

  // Auto-paginate between grid pages
  useEffect(() => {
    if (totalPages <= 1 || isPaused || spotlightInProgress) return;
    const intervalMs = (session?.page_interval_seconds ?? 10) * 1000;
    const id = setInterval(() => {
      setCurrentPage((prev) => (prev + 1) % totalPages);
    }, intervalMs);
    return () => clearInterval(id);
  }, [totalPages, isPaused, spotlightInProgress, session?.page_interval_seconds]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial
    }
  };

  if (loading) {
    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center gap-4">
        <LoadingIndicator size={64} />
        <p className="text-base font-medium text-[var(--md-sys-color-on-surface-variant)]">
          Connecting to Pledge Wall…
        </p>
      </div>
    );
  }

  if (notFound || !session) {
    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center gap-4 px-4 text-center">
        <h1 className="font-brand text-3xl font-bold">Showcase Not Found</h1>
        <Link href="/">
          <Button variant="filled" startIcon={<ArrowLeft className="h-4 w-4" />}>
            Back to Launcher
          </Button>
        </Link>
      </div>
    );
  }

  const { floating_signatures: floatingSignatures, show_showcase_header: showShowcaseHeader } = session;

  const headerStyle: React.CSSProperties =
    mode === 'dark'
      ? {
          background:
            'linear-gradient(95deg, var(--md-sys-color-primary-container) 0%, var(--md-sys-color-secondary-container) 100%)',
          color: 'var(--md-sys-color-on-primary-container)',
        }
      : {
          background:
            'linear-gradient(95deg, var(--md-sys-color-primary) 0%, var(--md-sys-color-secondary) 100%)',
          color: 'var(--md-sys-color-on-primary)',
        };

  return (
    <div
      onMouseMove={revealHud}
      onPointerDown={revealHud}
      className="relative flex h-screen w-screen flex-col overflow-hidden bg-[var(--md-sys-color-surface)] text-[var(--md-sys-color-on-surface)] select-none"
    >
      <ShowcaseBackgroundLayer background={session.showcase_background} />
      {showShowcaseHeader && (
        <header
          style={headerStyle}
          className="relative shrink-0 border-b-4 border-[var(--md-sys-color-tertiary)] px-6 py-4 shadow-md sm:px-10 sm:py-5"
        >
          <div className="mx-auto flex max-w-[1920px] items-center justify-between gap-6">
            <div className="flex min-w-0 items-center gap-4 sm:gap-5">
              {session.logo_data_url && (
                <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-white/95 p-2 shadow-sm sm:h-16 sm:w-16">
                  <img
                    src={session.logo_data_url}
                    alt={session.title}
                    className="h-full w-full object-contain"
                  />
                </div>
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                  <h1 className="truncate font-brand text-2xl font-extrabold tracking-tight sm:text-3xl lg:text-4xl">
                    {session.title}
                  </h1>
                  {session.subtitle && (
                    <span className="truncate text-sm font-semibold opacity-85 sm:text-lg">
                      {session.subtitle}
                    </span>
                  )}
                </div>
                {session.pledge_statement && (
                  <p className="mt-1 truncate text-xs opacity-90 sm:text-base">
                    {session.pledge_statement}
                  </p>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-3">
              <div className="flex items-center gap-2.5 rounded-full bg-black/15 px-4 py-2 backdrop-blur-sm">
                <span
                  className={[
                    'h-2.5 w-2.5 rounded-full',
                    connectionStatus === 'live'
                      ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]'
                      : 'bg-amber-400 animate-pulse',
                  ].join(' ')}
                />
                <span className="font-brand text-base font-bold sm:text-xl">
                  {pledges.length}
                </span>
                <span className="text-xs font-medium uppercase tracking-wider opacity-90 sm:text-sm">
                  {pledges.length === 1 ? 'Pledge' : 'Pledges'}
                </span>
              </div>
            </div>
          </div>
        </header>
      )}

      {/* Main Signature Grid Wall */}
      <main className="relative flex min-h-0 flex-1 flex-col px-5 py-5 sm:px-10 sm:py-7">
        {pledges.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]">
              <Sparkles className="h-10 w-10" />
            </div>
            <h2 className="font-brand text-2xl font-bold sm:text-3xl">
              Waiting for the first pledge…
            </h2>
            <p className="max-w-lg text-sm text-[var(--md-sys-color-on-surface-variant)] sm:text-base">
              As soon as guests sign at the kiosk, their signature will spotlight here and join the
              wall.
            </p>
          </div>
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={safePage}
              ref={gridRef}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.35, ease: [0.2, 0, 0, 1] }}
              style={{
                gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
                gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
              }}
              className="grid h-full w-full flex-1 gap-4 sm:gap-6"
            >
              {visibleSlice.map((pledge) => {
                const isNew = pledge.id === highlightedId;
                return (
                  <div
                    key={pledge.id}
                    className={[
                      'flex min-h-0 flex-col justify-between p-3 transition-all duration-500 sm:p-4',
                      floatingSignatures
                        ? (isNew ? 'scale-[1.04]' : '')
                        : 'rounded-[22px] border bg-[var(--md-sys-color-surface-container-lowest)]',
                      !floatingSignatures && (isNew
                        ? 'border-[var(--md-sys-color-primary)] ring-4 ring-[var(--md-sys-color-primary)]/25 shadow-lg'
                        : 'border-[var(--md-sys-color-outline-variant)]/70 shadow-xs'),
                    ].filter(Boolean).join(' ')}
                  >
                    <div
                      data-signature-id={pledge.id}
                      className={[
                        'flex min-h-0 flex-1 items-center justify-center overflow-hidden p-2',
                        !floatingSignatures && 'rounded-2xl bg-white shadow-xs ring-1 ring-black/5',
                      ].filter(Boolean).join(' ')}
                    >
                      <AnimatedSignature
                        strokeData={pledge.signature_strokes}
                        inkColor={floatingSignatures ? 'var(--md-sys-color-on-surface)' : '#111827'}
                        className={[
                          'h-full max-h-full w-full',
                          (activePledgeId === pledge.id || landing?.pledge.id === pledge.id) && 'opacity-0',
                        ].filter(Boolean).join(' ')}
                      />
                    </div>

                    {(pledge.name || pledge.organization) && (
                      <div className="mt-2 shrink-0 pt-1 text-center">
                        {pledge.name && (
                          <div className="truncate font-brand text-xs font-bold uppercase tracking-wide text-[var(--md-sys-color-on-surface)] sm:text-sm lg:text-base">
                            {pledge.name}
                          </div>
                        )}
                        {pledge.organization && (
                          <div className="truncate text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)] sm:text-xs">
                            {pledge.organization}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </motion.div>
          </AnimatePresence>
        )}

        {/* Pagination Dots Footer */}
        {totalPages > 1 && (
          <div className="mt-4 flex shrink-0 items-center justify-center gap-2">
            {Array.from({ length: totalPages }).map((_, idx) => {
              const active = idx === safePage;
              return (
                <button
                  key={idx}
                  type="button"
                  aria-label={`Go to page ${idx + 1}`}
                  disabled={spotlightInProgress}
                  onClick={() => setCurrentPage(idx)}
                  className={[
                    'h-2.5 rounded-full transition-all duration-300 cursor-pointer',
                    active
                      ? 'w-9 bg-[var(--md-sys-color-primary)]'
                      : 'w-2.5 bg-[var(--md-sys-color-outline-variant)] hover:bg-[var(--md-sys-color-outline)]',
                  ].join(' ')}
                />
              );
            })}
            <span className="ml-2 text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">
              Page {safePage + 1} / {totalPages}
            </span>
          </div>
        )}

        {/* Optional Corner Kiosk QR Badge */}
        {showQrBadge && kioskQrUrl && (
          <div className="absolute bottom-6 right-6 z-20 flex items-center gap-3 rounded-3xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)]/95 p-3 shadow-xl backdrop-blur-md">
            <img
              src={kioskQrUrl}
              alt="Scan to take the pledge"
              className="h-24 w-24 rounded-xl bg-white p-1"
            />
            <div className="pr-2">
              <div className="font-brand text-sm font-bold">Scan to Pledge</div>
              <div className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                Join the wall from
                <br />
                your mobile device
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Spotlight Hero Overlay (Queued Entrance for New Pledges) */}
      <AnimatePresence mode="wait" custom={Boolean(landing)}>
        {activeSpotlight && (
          <motion.div
            key={activeSpotlight.id}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.28 }}
            className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-6 backdrop-blur-md"
          >
            <motion.div
              initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.84, y: 32 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ type: 'spring', stiffness: 280, damping: 24 }}
              className={[
                'flex w-full max-w-4xl flex-col items-center gap-6 p-8 text-center sm:p-12',
                mode === 'light'
                  ? 'rounded-[40px] bg-white text-black shadow-2xl'
                  : floatingSignatures
                    ? 'text-white'
                    : 'rounded-[40px] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-on-surface)] shadow-2xl',
              ].join(' ')}
            >
              {showShowcaseHeader && (
                <div className="inline-flex items-center gap-2 rounded-full bg-[var(--md-sys-color-primary-container)] px-4 py-1.5 text-xs font-bold uppercase tracking-widest text-[var(--md-sys-color-on-primary-container)]">
                  <Sparkles className="h-4 w-4" />
                  <span>New Pledge Spotlight</span>
                </div>
              )}

              <motion.div
                ref={spotlightSignatureRef}
                variants={{
                  dismiss: (isLanding: boolean) => isLanding
                    ? { opacity: 0, transition: { duration: 0 } }
                    : {},
                }}
                exit="dismiss"
                className={[
                  'w-full p-6 sm:p-10',
                  !floatingSignatures && 'rounded-[28px] bg-white shadow-inner ring-1 ring-black/10',
                ].filter(Boolean).join(' ')}
              >
                <AnimatedSignature
                  key={activeSpotlight.id}
                  strokeData={activeSpotlight.signature_strokes}
                  animate={true}
                  inkColor={mode === 'light' || !floatingSignatures ? '#000000' : '#FFFFFF'}
                  className="mx-auto h-52 w-full sm:h-72"
                />
              </motion.div>

              {(activeSpotlight.name || activeSpotlight.organization || activeSpotlight.message) && (
                <div className="space-y-1.5">
                  {activeSpotlight.name && (
                    <h2 className="font-brand text-3xl font-extrabold uppercase tracking-wide sm:text-5xl">
                      {activeSpotlight.name}
                    </h2>
                  )}
                  {activeSpotlight.organization && (
                    <p className="text-lg font-medium opacity-85 sm:text-2xl">
                      {activeSpotlight.organization}
                    </p>
                  )}
                  {activeSpotlight.message && (
                    <p className="mx-auto mt-2 max-w-2xl text-sm italic opacity-85 sm:text-lg">
                      “{activeSpotlight.message}”
                    </p>
                  )}
                </div>
              )}

              <div className="h-1 w-24 overflow-hidden rounded-full bg-current/15" aria-hidden="true">
                <motion.div
                  key={spotlightSeconds}
                  initial={{ scaleX: 1 }}
                  animate={{ scaleX: 0 }}
                  transition={{ duration: spotlightSeconds, ease: 'linear' }}
                  className="h-full w-full origin-left rounded-full bg-current/60"
                />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {landing && (
        <motion.div
          aria-hidden="true"
          className="pointer-events-none fixed z-50 origin-top-left"
          style={{
            left: landing.from.x,
            top: landing.from.y,
            width: landing.from.width,
            height: landing.from.height,
            color: landing.from.ink,
          }}
          animate={{
            x: landing.to.x - landing.from.x,
            y: landing.to.y - landing.from.y,
            scale: landing.to.width / landing.from.width,
            color: [landing.from.ink, landing.from.ink, landing.to.ink],
          }}
          transition={{ duration: 0.48, ease: [0.4, 0, 0.2, 1], times: [0, 0.45, 1] }}
          onAnimationComplete={() => {
            setHighlightedId(landing.pledge.id);
            setLanding(null);
          }}
        >
          <AnimatedSignature strokeData={landing.pledge.signature_strokes} inkColor="currentColor" className="block h-full w-full" />
        </motion.div>
      )}

      {/* Auto-Hiding Floating Control Pill */}
      <AnimatePresence>
        {hudVisible && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            transition={{ duration: 0.2 }}
            className="fixed bottom-5 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1 rounded-full border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)]/92 px-3 py-1.5 shadow-xl backdrop-blur-md"
          >
            <Tooltip text="Previous Page">
              <IconButton
                type="button"
                variant="standard"
                size="sm"
                aria-label="Previous Page"
                disabled={totalPages <= 1 || spotlightInProgress}
                onClick={() => setCurrentPage((p) => (p - 1 + totalPages) % totalPages)}
                icon={<ChevronLeft className="h-5 w-5" />}
              />
            </Tooltip>

            <Tooltip text={isPaused ? 'Resume Auto-Cycle' : 'Pause Auto-Cycle'}>
              <IconButton
                type="button"
                variant="tonal"
                size="sm"
                aria-label={isPaused ? 'Resume auto-cycle' : 'Pause auto-cycle'}
                onClick={() => setIsPaused((v) => !v)}
                icon={isPaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
              />
            </Tooltip>

            <Tooltip text="Next Page">
              <IconButton
                type="button"
                variant="standard"
                size="sm"
                aria-label="Next Page"
                disabled={totalPages <= 1 || spotlightInProgress}
                onClick={() => setCurrentPage((p) => (p + 1) % totalPages)}
                icon={<ChevronRight className="h-5 w-5" />}
              />
            </Tooltip>

            <div className="mx-1 h-5 w-px bg-[var(--md-sys-color-outline-variant)]" />

            <Tooltip text="Replay Latest Spotlight">
              <IconButton
                type="button"
                variant="standard"
                size="sm"
                aria-label="Replay Latest Spotlight"
                disabled={pledges.length === 0}
                onClick={() => {
                  const last = pledges[pledges.length - 1];
                  if (last) setSpotlightQueue((q) => [...q, last]);
                }}
                icon={<Sparkles className="h-4 w-4" />}
              />
            </Tooltip>

            <Tooltip text={showQrBadge ? 'Hide Kiosk QR' : 'Show Kiosk QR'}>
              <IconButton
                type="button"
                variant={showQrBadge ? 'filled' : 'standard'}
                size="sm"
                aria-label="Toggle Kiosk QR Overlay"
                onClick={() => setShowQrBadge((v) => !v)}
                icon={<QrCode className="h-4 w-4" />}
              />
            </Tooltip>

            <ThemeToggle variant="standard" size="sm" />

            <Tooltip text={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}>
              <IconButton
                type="button"
                variant="standard"
                size="sm"
                aria-label="Toggle Fullscreen"
                onClick={toggleFullscreen}
                icon={
                  isFullscreen ? (
                    <Minimize2 className="h-4 w-4" />
                  ) : (
                    <Maximize2 className="h-4 w-4" />
                  )
                }
              />
            </Tooltip>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
