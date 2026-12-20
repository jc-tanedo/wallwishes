'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Button, IconButton, LinearProgressIndicator, LoadingIndicator, Tooltip } from 'm3-expressive-react';
import {
  ArrowLeft,
  Award,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  MessageSquareQuote,
  Minimize2,
  Pause,
  Play,
  QrCode,
  Sparkles,
  Target,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import QRCode from 'qrcode';
import { AnimatedSignature } from '@/components/AnimatedSignature';
import { ReviewCard, ReviewReveal } from '@/components/ReviewReveal';
import { buildReviewReveal, nextReviewScrollTop } from '@/lib/review-reveal';
import { ThemeToggle } from '@/components/ThemeToggle';
import { ShowcaseBackgroundLayer } from '@/components/ShowcaseBackgroundLayer';
import { canFloat, classicSurface, foreground, wallInk } from '@/lib/branding';
import { COLLAGE_HIGHLIGHT_SCALE, computeGoalProgress } from '@/lib/engagement';
import { getReviewGrid, getWallStyle, getWallStyleAnimation, getWallStyleCardPresentation, type WallOverlayEffect } from '@/lib/wall-styles';
import { useWallScreen } from '@/lib/live-session/react';
import { wallCollagePage, isSpotlightBlocking } from '@/lib/live-session/wall';
import { computeWallGridGeometry } from '@/lib/wall-layout';
import type { PledgePublic } from '@/lib/types';
import { buildPublicUrl } from '@/lib/url';

function measureReview(element: HTMLElement | null | undefined) {
  if (!element) return null;
  const rect = element.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  return { x: rect.x, y: rect.y, width: rect.width, height: rect.height, ink: getComputedStyle(element).color };
}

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
  pledge: PledgePublic;
  from: SignaturePosition;
  to: SignaturePosition;
}

function WallOverlayLayer({ effect }: { effect: WallOverlayEffect }) {
  if (effect === 'none') return null;
  const cls =
    effect === 'gold-sheen'
      ? 'wall-fx-sheen'
      : effect === 'blueprint-scan'
        ? 'wall-fx-scan'
        : 'wall-fx-parchment';
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
      <div className={cls} />
    </div>
  );
}

export default function ShowcaseWallPage() {
  const params = useParams<{ sessionId: string }>();
  const sessionId = params.sessionId;
  const reduceMotion = useReducedMotion();
  const {
    theme: mode, session, pledges, loading, notFound, connectionStatus, spotlight,
    page: currentPage, paused: isPaused, celebration, tickerIndex, actions,
  } = useWallScreen(sessionId);
  const activeSpotlight = spotlight.status === 'spotlight' ? spotlight.pledge : null;
  const spotlightReady = spotlight.status === 'spotlight' && spotlight.ready;
  const landingId = spotlight.status === 'landing' ? spotlight.pledgeId : null;
  const highlightedId = spotlight.status === 'highlight' ? spotlight.pledgeId : null;
  const { setPage: setCurrentPage, setPaused, finishSpotlight, finishLanding } = actions;
  const [showQrBadge, setShowQrBadge] = useState(false);
  const [kioskQrUrl, setKioskQrUrl] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [landingMeasurement, setLandingMeasurement] = useState<SpotlightLanding | null>(null);
  const landing = landingMeasurement?.pledge.id === landingId ? landingMeasurement : null;
  const spotlightSignatureRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const [boardAspect, setBoardAspect] = useState(16 / 9);
  const observeGrid = useCallback((element: HTMLDivElement | null) => {
    gridRef.current = element;
    if (!element) return;
    const measure = () => {
      if (element.clientHeight) setBoardAspect(element.clientWidth / element.clientHeight);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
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

  const grid = useMemo(() => landing?.grid ?? computeWallGridGeometry(pledges.length, session),
    [landing, pledges.length, session]);
  const { cols, rows, pledgeCount } = grid;
  const perPage = cols * rows;
  const spotlightSeconds = activeSpotlight?.review_text && session?.submission_type === 'textarea'
    ? buildReviewReveal(activeSpotlight.review_text, session.review_animation ?? 'living-typography', session.spotlight_seconds ?? 5).duration
    : session?.spotlight_seconds ?? 5;
  const spotlightInProgress = isSpotlightBlocking(spotlight);

  useLayoutEffect(() => {
    if (!activeSpotlight || !spotlightReady) return;
    const reviewMode = session?.submission_type === 'textarea';
    const selector = `[data-${reviewMode ? 'review' : 'signature'}-id="${CSS.escape(activeSpotlight.id)}"]`;
    const viewport = spotlightSignatureRef.current;
    let pageTimer: ReturnType<typeof setTimeout>;
    function advance() {
      if (reviewMode && viewport) {
        const top = nextReviewScrollTop(viewport.scrollTop, viewport.clientHeight, viewport.scrollHeight);
        if (top !== null) {
          viewport.scrollTop = top;
          pageTimer = setTimeout(advance, 3500);
          return;
        }
      }
      const from = reduceMotion ? null : reviewMode ? measureReview(viewport?.querySelector('article')) : measureSignature(viewport);
      const target = gridRef.current?.querySelector<HTMLElement>(reviewMode ? `${selector} article` : selector);
      const to = from ? reviewMode ? measureReview(target) : measureSignature(target) : null;
      if (from && to) setLandingMeasurement({ pledge, from, to, grid });
      finishSpotlight(pledge.id, Boolean(from && to));
    }
    const pledge = activeSpotlight;
    advance();
    return () => clearTimeout(pageTimer);
  }, [activeSpotlight, spotlightReady, reduceMotion, grid, finishSpotlight, session?.submission_type]);

  const totalPages = Math.max(1, Math.ceil(pledgeCount / perPage));
  const safePage = Math.min(currentPage, totalPages - 1);
  const visibleSlice = useMemo(() => {
    const start = safePage * perPage;
    return pledges.slice(start, start + perPage);
  }, [pledges, safePage, perPage]);

  const collagePlacements = session?.engagement_config.wall_layout === 'collage'
    ? wallCollagePage(visibleSlice, grid, boardAspect) : [];
  const tickerPledges = pledges.filter((p) => Boolean(p.message?.trim()));
  const tickerEnabled = Boolean(session?.engagement_config.show_message_ticker && tickerPledges.length > 0);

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
          Connecting to wall…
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

  const {
    floating_signatures: floatingInk,
    show_showcase_header: showShowcaseHeader,
    show_pledge_names: showPledgeNames,
    engagement_config: engagementConfig,
  } = session;

  const reviewMode = session.submission_type === 'textarea';
  const isCollageLayout = engagementConfig.wall_layout === 'collage';
  const wallStyle = engagementConfig.wall_style ?? 'classic';
  const styleSpec = getWallStyle(wallStyle, engagementConfig);
  const floating = floatingInk && canFloat(engagementConfig);
  const spotlightColor = classicSurface(engagementConfig, floating);
  const cardColor = floating ? undefined : spotlightColor;
  const tileInk = wallInk(engagementConfig, floating);
  const boardText = engagementConfig.board_color ? foreground(engagementConfig.board_color) : undefined;
  const styleAnim = getWallStyleAnimation(wallStyle, Boolean(reduceMotion));
  const reviewGrid = getReviewGrid(styleSpec);
  const floatingSignatures = floating || Boolean(styleSpec);
  const goalProgress = computeGoalProgress(pledges.length, engagementConfig);
  const activeTickerPledge = tickerEnabled
    ? tickerPledges[tickerIndex % tickerPledges.length]
    : null;
  const spotlightName = showPledgeNames && activeSpotlight?.name;

  return (
    <div
      style={{ backgroundColor: engagementConfig.board_color, '--color-amber-500': engagementConfig.accent_color } as React.CSSProperties}
      onMouseMove={revealHud}
      onPointerDown={revealHud}
      className="relative flex h-screen w-screen flex-col overflow-hidden bg-[var(--md-sys-color-surface)] text-[var(--md-sys-color-on-surface)] select-none"
    >
      {!styleSpec && <ShowcaseBackgroundLayer background={session.showcase_background} />}
      {showShowcaseHeader && (
        <header
          style={{ borderColor: engagementConfig.accent_color ?? undefined }}
          className="showcase-header-colors relative shrink-0 border-b-4 border-[var(--md-sys-color-tertiary)] px-6 py-4 shadow-md sm:px-10 sm:py-5"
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
                  {session?.submission_type === 'textarea' ? pledges.length === 1 ? 'Review' : 'Reviews' : pledges.length === 1 ? 'Pledge' : 'Pledges'}
                </span>
              </div>
            </div>
          </div>
        </header>
      )}

      {/* Main submission wall */}
      <main
        className="relative flex min-h-0 flex-1 flex-col px-5 py-5 sm:px-10 sm:py-7"
        style={styleSpec ? { background: styleSpec.boardBackground } : undefined}
      >
        {styleSpec && <ShowcaseBackgroundLayer background={session.showcase_background} />}
        {goalProgress.enabled && (
          <div className="relative z-10 mx-auto mb-4 flex w-full max-w-4xl items-center gap-4 rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)]/90 px-4 py-2.5 shadow-xs backdrop-blur-sm">
            <div className="flex shrink-0 items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--md-sys-color-primary)] sm:text-sm">
              <Target className="h-4 w-4" />
              <span>{engagementConfig.goal_label}</span>
            </div>
            <div className="min-w-0 flex-1">
              <LinearProgressIndicator
                value={goalProgress.ratio}
                shape="wavy"
                thickness={6}
                aria-label={`${engagementConfig.goal_label}: ${goalProgress.percent}%`}
              />
            </div>
            <div className="flex shrink-0 items-center gap-2 font-brand text-xs font-bold sm:text-sm">
              <span>
                {goalProgress.current.toLocaleString()} / {goalProgress.target.toLocaleString()}
              </span>
              <span className="rounded-full bg-[var(--md-sys-color-primary-container)] px-2.5 py-0.5 text-[var(--md-sys-color-on-primary-container)]">
                {goalProgress.reached ? 'Goal Reached!' : `${goalProgress.percent}%`}
              </span>
            </div>
          </div>
        )}

        {pledges.length === 0 ? (
          <div className="relative z-10 flex flex-1 flex-col items-center justify-center gap-4 text-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]">
              <Sparkles className="h-10 w-10" />
            </div>
            <h2
              style={{ color: boardText ?? styleSpec?.boardTextColor }}
              className="font-brand text-2xl font-bold sm:text-3xl"
            >
              {session?.submission_type === 'textarea' ? 'Waiting for the first review…' : 'Waiting for the first pledge…'}
            </h2>
            <p
              style={{ color: boardText ?? styleSpec?.boardSubTextColor }}
              className="max-w-lg text-sm text-[var(--md-sys-color-on-surface-variant)] sm:text-base"
            >
              {session?.submission_type === 'textarea'
                ? 'As soon as guests share a review, it will spotlight here and join the wall.'
                : 'As soon as guests sign at the kiosk, their signature will spotlight here and join the wall.'}
            </p>
          </div>
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={`${safePage}-${engagementConfig.wall_layout}-${wallStyle}`}
              ref={observeGrid}
              initial={styleAnim.pageTransition.initial}
              animate={styleAnim.pageTransition.animate}
              exit={styleAnim.pageTransition.exit}
              transition={styleAnim.pageTransition.transition}
              style={
                isCollageLayout
                  ? undefined
                  : {
                      gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
                      gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
                    }
              }
              className={
                isCollageLayout
                  ? 'relative h-full w-full flex-1'
                  : styleSpec
                    ? 'relative grid h-full w-full flex-1 gap-2 sm:gap-4 [container-type:size]'
                    : 'grid h-full w-full flex-1 gap-4 sm:gap-6'
              }
            >
              {visibleSlice.map((pledge, idx) => {
                const isNew = pledge.id === highlightedId;
                const isLandingOrSpotlit =
                  activeSpotlight?.id === pledge.id || landing?.pledge.id === pledge.id;
                const cardStyle = styleSpec
                  ? getWallStyleCardPresentation(styleSpec, pledge.id, isNew)
                  : null;
                const displayName = showPledgeNames && pledge.name;
                const placement = isCollageLayout ? collagePlacements[idx] : null;
                const baseTilt = placement ? 0 : cardStyle?.tilt ?? 0;
                const cardEnterAnim = styleAnim.cardEnter(idx, baseTilt);
                const { transition: cardHighlightTransition, ...cardHighlightTarget } =
                  styleAnim.cardHighlight(baseTilt);
                const cardAnimate =
                  !styleSpec || reduceMotion
                    ? undefined
                    : isNew
                      ? cardHighlightTarget
                      : styleAnim.ambientSway && !isLandingOrSpotlit
                        ? {
                            opacity: 1,
                            x: 0,
                            y: 0,
                            scale: 1,
                            rotate: [baseTilt - 1.1, baseTilt + 1.1, baseTilt - 1.1],
                          }
                        : {
                            opacity: 1,
                            x: 0,
                            y: 0,
                            scale: 1,
                            rotate: baseTilt,
                          };
                const cardTransition =
                  !styleSpec || reduceMotion
                    ? undefined
                    : isNew
                      ? cardHighlightTransition
                      : styleAnim.ambientSway && !isLandingOrSpotlit
                        ? {
                            duration: styleAnim.ambientSwayDuration(pledge.id),
                            repeat: Infinity,
                            ease: 'easeInOut' as const,
                          }
                        : cardEnterAnim.transition;

                return (
                  <div
                    key={pledge.id}
                    style={{
                      ...(styleSpec && !placement && {
                        maxWidth: `${styleSpec.maxWidthFactor / rows}cqh`,
                      }),
                      ...(placement && {
                        position: 'absolute',
                        left: `${placement.leftPercent}%`,
                        top: `${placement.topPercent}%`,
                        width: `${placement.widthPercent}%`,
                        height: `${placement.heightPercent}%`,
                        zIndex: isNew ? 15 : placement.zIndex,
                        transform: `translate(-50%, -50%) rotate(${placement.rotationDeg}deg) scale(${isNew ? placement.scale * COLLAGE_HIGHLIGHT_SCALE : placement.scale})`,
                      }),
                    }}
                    className={[
                      'flex min-h-0 flex-col',
                      !placement && 'transition-transform duration-500',
                      styleSpec ? 'h-full w-full min-w-0 justify-self-center' : '',
                      !styleSpec && floatingSignatures && !placement && isNew ? 'scale-[1.04]' : '',
                    ].filter(Boolean).join(' ')}
                  >
                    <motion.div
                      initial={styleSpec && !reduceMotion ? placement ? { opacity: 0 } : cardEnterAnim.initial : undefined}
                      animate={placement && styleSpec ? { opacity: 1 } : cardAnimate}
                      transition={placement ? { duration: reduceMotion ? 0 : 0.25 } : cardTransition}
                      style={{
                        backgroundColor: styleSpec ? undefined : cardColor,
                        borderColor: !styleSpec ? engagementConfig.accent_color ?? undefined : undefined,
                        '--md-sys-color-on-surface': tileInk,
                        '--md-sys-color-on-surface-variant': tileInk,
                        ...(styleSpec && {
                          background: cardStyle?.background,
                          transformOrigin: styleAnim.transformOrigin,
                          filter: cardStyle?.filter,
                          '--md-sys-color-on-surface': cardStyle?.nameColor,
                          '--md-sys-color-on-surface-variant': cardStyle?.subTextColor,
                          ...(reduceMotion && !placement ? { rotate: `${baseTilt}deg` } : {}),
                        }),
                      } as React.CSSProperties}
                      className={[
                        'relative flex h-full w-full min-h-0 flex-col justify-between transition-shadow duration-500',
                        styleSpec ? '[container-type:size]' : 'p-3 sm:p-4',
                        !styleSpec &&
                          !floatingSignatures &&
                          'rounded-[22px] border bg-[var(--md-sys-color-surface-container-lowest)]',
                        !styleSpec &&
                          !floatingSignatures &&
                          (isNew
                            ? 'border-[var(--md-sys-color-primary)] ring-4 ring-[var(--md-sys-color-primary)]/25 shadow-lg'
                            : 'border-[var(--md-sys-color-outline-variant)]/70 shadow-xs'),
                      ].filter(Boolean).join(' ')}
                    >
                      {styleSpec && isNew && <WallOverlayLayer effect={styleAnim.overlayEffect} />}
                      {session?.submission_type === 'textarea' ? (
                        <div data-review-id={pledge.id} style={reviewGrid} className={['min-h-0 flex-1 overflow-hidden', isLandingOrSpotlit && 'opacity-0'].filter(Boolean).join(' ')}>
                          <ReviewCard
                            compact
                            fit
                            text={pledge.review_text ?? ''}
                            rating={pledge.rating}
                            name={displayName || null}
                            organization={pledge.organization}
                            cardStyle={{ color: cardStyle?.nameColor ?? tileInk, backgroundColor: styleSpec ? undefined : cardColor ?? 'transparent' }}
                            className="col-start-2 row-start-2 h-full min-h-0 border-0 bg-transparent text-[var(--md-sys-color-on-surface)] shadow-none"
                          />
                        </div>
                      ) : (
                        <div data-signature-id={pledge.id} style={cardStyle ? { padding: cardStyle.sigPadding } : { backgroundColor: cardColor }} className={['flex min-h-0 flex-1 items-center justify-center overflow-hidden', !styleSpec && 'p-2', !floatingSignatures && 'rounded-2xl bg-white shadow-xs ring-1 ring-black/5'].filter(Boolean).join(' ')}>
                          <AnimatedSignature strokeData={pledge.signature_strokes} inkColor={tileInk ?? (styleSpec ? cardStyle?.inkColor : floatingSignatures ? 'var(--md-sys-color-on-surface)' : '#111827')} className={['h-full max-h-full w-full', isLandingOrSpotlit && 'opacity-0'].filter(Boolean).join(' ')} />
                        </div>
                      )}

                      {!reviewMode && (displayName || pledge.organization) && (
                        <div
                          style={cardStyle ? { padding: cardStyle.labelPadding } : undefined}
                          className={
                            styleSpec
                              ? 'shrink-0 text-center [&>div]:text-[length:min(10cqh,1rem)]! [&>div]:leading-tight'
                              : 'mt-2 shrink-0 pt-1 text-center'
                          }
                        >
                          {displayName && (
                            <div className="truncate font-brand text-xs font-bold uppercase tracking-wide text-[var(--md-sys-color-on-surface)] sm:text-sm lg:text-base">
                              {displayName}
                            </div>
                          )}
                          {pledge.organization && (
                            <div className="truncate text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)] sm:text-xs">
                              {pledge.organization}
                            </div>
                          )}
                        </div>
                      )}
                    </motion.div>
                  </div>
                );
              })}
            </motion.div>
          </AnimatePresence>
        )}

        {/* Featured Message Quote Ticker */}
        {activeTickerPledge && (
          <div className="relative z-10 mx-auto mt-3 flex w-full max-w-3xl shrink-0 items-center justify-center">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTickerPledge.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.25 }}
                className="flex w-full items-center gap-3 rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)]/92 px-5 py-2.5 shadow-sm backdrop-blur-md"
              >
                <MessageSquareQuote className="h-5 w-5 shrink-0 text-[var(--md-sys-color-primary)]" />
                <div className="min-w-0 flex-1 truncate text-sm font-medium text-[var(--md-sys-color-on-surface)]">
                  “{activeTickerPledge.message}”
                </div>
                {(showPledgeNames && activeTickerPledge.name) || activeTickerPledge.organization ? (
                  <div className="shrink-0 text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">
                    — {showPledgeNames && activeTickerPledge.name ? activeTickerPledge.name : activeTickerPledge.organization}
                  </div>
                ) : null}
              </motion.div>
            </AnimatePresence>
          </div>
        )}

        {/* Pagination Dots Footer */}
        {totalPages > 1 && (
          <div className="relative z-10 mt-4 flex shrink-0 items-center justify-center gap-2">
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
            <span
              style={{ color: boardText ?? styleSpec?.boardSubTextColor }}
              className="ml-2 text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]"
            >
              Page {safePage + 1} / {totalPages}
            </span>
          </div>
        )}

        {/* Optional Corner Kiosk QR Badge */}
        {showQrBadge && kioskQrUrl && (
          <div className="absolute bottom-6 right-6 z-20 flex items-center gap-3 rounded-3xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)]/95 p-3 shadow-xl backdrop-blur-md">
            <img
              src={kioskQrUrl}
              alt={reviewMode ? 'Scan to leave a review' : 'Scan to take the pledge'}
              className="h-24 w-24 rounded-xl bg-white p-1"
            />
            <div className="pr-2">
              <div className="font-brand text-sm font-bold">Scan to {reviewMode ? 'Review' : 'Pledge'}</div>
              <div className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                Join the wall from
                <br />
                your mobile device
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Milestone Celebration Overlay */}
      <AnimatePresence>
        {celebration && (
          <motion.div
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -24, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -16, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 320, damping: 24 }}
            className="pointer-events-none fixed top-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3.5 rounded-full border-2 border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary-container)] px-6 py-3 text-[var(--md-sys-color-on-primary-container)] shadow-2xl backdrop-blur-md"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]">
              <Award className="h-5 w-5" />
            </div>
            <div>
              <div className="font-brand text-base font-extrabold tracking-tight sm:text-lg">
                {celebration.isGoalReached
                  ? `${engagementConfig.goal_label} Reached! (${celebration.target.toLocaleString()} ${reviewMode ? 'Reviews' : 'Pledges'})`
                  : `Milestone Reached: ${celebration.count.toLocaleString()} ${reviewMode ? 'Reviews' : 'Pledges'} (${celebration.percent}%)`}
              </div>
              <div className="text-xs font-medium opacity-85">
                Thank you to everyone contributing to {session.title}!
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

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
              initial={styleAnim.spotlightEnter.initial}
              animate={styleAnim.spotlightEnter.animate}
              exit={styleAnim.spotlightEnter.exit}
              transition={styleAnim.spotlightEnter.transition}
              style={
                !reviewMode && styleSpec
                  ? {
                      background: styleSpec.cardBackground(activeSpotlight.id),
                      color: styleSpec.nameColor,
                      transformOrigin: styleAnim.transformOrigin,
                      padding: styleSpec.spotlightPadding,
                      filter: 'drop-shadow(0 25px 35px rgba(0, 0, 0, 0.45))',
                    }
                  : !reviewMode ? { backgroundColor: spotlightColor, color: tileInk, borderColor: engagementConfig.accent_color ?? undefined } : undefined
              }
              className={[
                'relative flex w-full max-w-4xl flex-col items-center gap-6 text-center',
                reviewMode ? 'text-white' : styleSpec
                  ? ''
                  : mode === 'light'
                    ? 'rounded-[40px] bg-white p-8 text-black shadow-2xl sm:p-12'
                    : floatingSignatures
                      ? 'p-8 text-white sm:p-12'
                      : 'rounded-[40px] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] p-8 text-[var(--md-sys-color-on-surface)] shadow-2xl sm:p-12',
              ].filter(Boolean).join(' ')}
            >
              {styleSpec && <WallOverlayLayer effect={styleAnim.overlayEffect} />}
              {showShowcaseHeader && (
                <div
                  style={engagementConfig.accent_color ? {
                    backgroundColor: engagementConfig.accent_color, color: foreground(engagementConfig.accent_color),
                  } : styleSpec?.spotlightBadgeStyle}
                  className="relative z-10 inline-flex items-center gap-2 rounded-full bg-[var(--md-sys-color-primary-container)] px-4 py-1.5 text-xs font-bold uppercase tracking-widest text-[var(--md-sys-color-on-primary-container)]"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>{reviewMode ? 'Review Spotlight' : 'New Pledge Spotlight'}</span>
                </div>
              )}

              <motion.div
                ref={spotlightSignatureRef}
                style={!reviewMode && !styleSpec ? { backgroundColor: spotlightColor } : undefined}
                variants={{
                  dismiss: (isLanding: boolean) => isLanding
                    ? { opacity: 0, transition: { duration: 0 } }
                    : {},
                }}
                exit="dismiss"
                className={reviewMode ? 'w-full max-h-[min(68dvh,620px)] overflow-y-auto rounded-2xl' : [
                  'w-full p-6 sm:p-10',
                  !floatingSignatures && 'rounded-[28px] bg-white shadow-inner ring-1 ring-black/10',
                ].filter(Boolean).join(' ')}
              >
                {session?.submission_type === 'textarea'
                  ? <div style={styleSpec ? { ...reviewGrid, background: styleSpec.cardBackground(activeSpotlight.id) } : undefined}>
                      <ReviewReveal
                        key={activeSpotlight.id}
                        text={activeSpotlight.review_text ?? ''}
                        animation={session.review_animation ?? 'living-typography'}
                        spotlightSeconds={session.spotlight_seconds ?? 5}
                        rating={activeSpotlight.rating}
                        name={showPledgeNames ? activeSpotlight.name : null}
                        organization={activeSpotlight.organization}
                        replayKey={activeSpotlight.id}
                        className={styleSpec ? 'showcase-review-spotlight col-start-2 row-start-2' : undefined}
                        cardStyle={styleSpec ? { background: 'transparent', color: styleSpec.nameColor } : { backgroundColor: spotlightColor, color: tileInk, borderColor: engagementConfig.accent_color ?? undefined }}
                      />
                    </div>
                  : <AnimatedSignature key={activeSpotlight.id} strokeData={activeSpotlight.signature_strokes} animate={true} animationStyle={styleAnim.signatureAnimation} inkColor={tileInk ?? (styleSpec ? styleSpec.inkColor : mode === 'light' || !floatingSignatures ? '#000000' : '#FFFFFF')} className="mx-auto h-52 w-full sm:h-72" />}
              </motion.div>

              {session?.submission_type !== 'textarea' && (spotlightName || activeSpotlight.organization || activeSpotlight.message) && (
                <div className="space-y-1.5">
                  {spotlightName && (
                    <h2 className="font-brand text-3xl font-extrabold uppercase tracking-wide sm:text-5xl">
                      {spotlightName}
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
            ...(reviewMode
              ? { scaleX: landing.to.width / landing.from.width, scaleY: landing.to.height / landing.from.height }
              : { scale: landing.to.width / landing.from.width }),
            color: [landing.from.ink, landing.from.ink, landing.to.ink],
          }}
          transition={styleAnim.landingTransition}
          onAnimationComplete={() => {
            finishLanding(landing.pledge.id);
            setLandingMeasurement(null);
          }}
        >
          {session?.submission_type === 'textarea'
            ? <ReviewCard compact fit cardStyle={{ color: 'inherit', background: 'transparent' }} text={landing.pledge.review_text ?? ''} rating={landing.pledge.rating} name={showPledgeNames ? landing.pledge.name : null} organization={landing.pledge.organization} className="h-full border-0 bg-transparent p-2 shadow-none text-[clamp(.5rem,1.1vw,1rem)]" />
            : <AnimatedSignature strokeData={landing.pledge.signature_strokes} inkColor="currentColor" className="block h-full w-full" />}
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
                onClick={() => setPaused(!isPaused)}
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
                onClick={actions.replayLatest}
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

            <ThemeToggle variant="standard" size="sm" onChange={actions.changeTheme} />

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
