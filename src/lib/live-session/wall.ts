import { computeCollagePlacements, computeMilestoneThresholds, detectCrossedMilestone, type MilestoneEvent } from '../engagement';
import { buildReviewReveal } from '../review-reveal';
import { isVisiblePledge, toPublicPledge, type PledgePublic, type SessionPublic, type ThemeMode } from '../types';
import { computeWallGridGeometry } from '../wall-layout';
import { liveSession, responseData, screenState, sessionAppearance, type ConnectionStatus, type ScreenPorts } from './runtime';

export type SpotlightState =
  | { status: 'idle' }
  | { status: 'spotlight'; pledge: PledgePublic; ready: boolean; idleReview?: boolean }
  | { status: 'landing'; pledgeId: string }
  | { status: 'highlight'; pledgeId: string };

const IDLE_SPOTLIGHT: SpotlightState = { status: 'idle' };

export function isSpotlightBlocking(spotlight: SpotlightState): boolean {
  return spotlight.status === 'spotlight' || spotlight.status === 'landing';
}

export function comparePledgesByOrder(left: PledgePublic, right: PledgePublic) {
  const time = left.created_at.localeCompare(right.created_at);
  if (time || !left.seq || !right.seq) return time;
  return left.seq.length - right.seq.length || left.seq.localeCompare(right.seq);
}

export function createWallController(id: string, ports: ScreenPorts) {
  const appearance = sessionAppearance(id, ports.storage);
  const state = screenState({
    session: null as SessionPublic | null,
    pledges: [] as PledgePublic[],
    loading: true,
    notFound: false,
    connectionStatus: 'connecting' as ConnectionStatus,
    theme: 'light' as ThemeMode,
    page: 0,
    paused: false,
    tickerIndex: 0,
    spotlight: IDLE_SPOTLIGHT,
    celebration: null as MilestoneEvent | null,
  }, ports.clock);
  const queue: string[] = [];
  const celebrated = new Set<number>();
  let initialized = false;
  let pageInterval = 0;
  let reviewIdleIndex = -1;

  function schedulePage() {
    const { session, pledges, paused, spotlight } = state.getSnapshot();
    const { totalPages } = computeWallGridGeometry(pledges.length, session);
    const interval = !paused && !isSpotlightBlocking(spotlight) && totalPages > 1
      ? (session?.page_interval_seconds ?? 10) * 1000 : 0;
    if (interval === pageInterval && state.hasTimer('page')) return;
    state.cancel('page');
    pageInterval = interval;
    if (!interval) return;
    state.timer('page', interval, () => {
      const current = state.getSnapshot();
      const pages = computeWallGridGeometry(current.pledges.length, current.session).totalPages;
      state.set({ page: (current.page + 1) % pages });
      schedulePage();
    });
  }

  function scheduleTicker() {
    const { session, pledges, paused } = state.getSnapshot();
    const count = pledges.filter((p) => Boolean(p.message?.trim())).length;
    if (paused || !session?.engagement_config.show_message_ticker || count < 2) {
      state.cancel('ticker');
      return;
    }
    if (!state.hasTimer('ticker')) {
      state.timer('ticker', 6500, () => {
        state.set({ tickerIndex: state.getSnapshot().tickerIndex + 1 });
        scheduleTicker();
      });
    }
  }

  function scheduleReviewIdle() {
    const current = state.getSnapshot();
    if (current.paused || current.session?.submission_type !== 'textarea' || current.spotlight.status !== 'idle' || !current.pledges.length) {
      state.cancel('review-idle');
      return;
    }
    if (state.hasTimer('review-idle')) return;
    state.timer('review-idle', 45_000, () => {
      const { pledges } = state.getSnapshot();
      if (!pledges.length) return;
      reviewIdleIndex = (reviewIdleIndex + 1) % pledges.length;
      queue.push(pledges[reviewIdleIndex].id);
      selectSpotlight(true);
    });
  }

  function selectSpotlight(idleReview = false) {
    const { spotlight, pledges, session } = state.getSnapshot();
    const interruptIdle = spotlight.status === 'spotlight' && spotlight.idleReview && queue.length > 0;
    if (isSpotlightBlocking(spotlight) && !interruptIdle) return;
    while (queue.length) {
      state.cancel('review-idle');
      const next = queue.shift();
      const index = pledges.findIndex((pledge) => pledge.id === next);
      if (index < 0) continue;
      const { perPage } = computeWallGridGeometry(pledges.length, session);
      state.cancel('highlight');
      const selected = pledges[index];
      state.set({ spotlight: { status: 'spotlight', pledge: selected, ready: false, ...(idleReview && { idleReview }) }, page: Math.floor(index / perPage) });
      const spotlightSeconds = session?.submission_type === 'textarea'
        ? buildReviewReveal(selected.review_text ?? '', session.review_animation ?? 'living-typography', session.spotlight_seconds ?? 5).duration
        : session?.spotlight_seconds ?? 5;
      state.timer('spotlight', spotlightSeconds * 1000, () => {
        const current = state.getSnapshot().spotlight;
        if (current.status === 'spotlight' && current.pledge.id === selected.id) {
          state.set({ spotlight: { ...current, ready: true } });
        }
      });
      break;
    }
    schedulePage();
    scheduleReviewIdle();
  }

  function reconcile(pledges: PledgePublic[], session: SessionPublic | null = state.getSnapshot().session) {
    const previous = state.getSnapshot();
    pledges = pledges.filter(isVisiblePledge).sort(comparePledgesByOrder);
    if (session?.submission_type === 'textarea' && !session.show_pledge_names) {
      pledges = pledges.map(pledge => pledge.name ? toPublicPledge(pledge, false) : pledge);
    }
    const ids = new Set(pledges.map((pledge) => pledge.id));
    const priorSpotlight = previous.spotlight;
    let spotlight = priorSpotlight.status === 'spotlight' && !ids.has(priorSpotlight.pledge.id)
      ? IDLE_SPOTLIGHT
      : priorSpotlight.status === 'landing' && !ids.has(priorSpotlight.pledgeId)
        ? IDLE_SPOTLIGHT
        : priorSpotlight;
    if (spotlight.status !== 'spotlight') state.cancel('spotlight');
    for (let index = queue.length - 1; index >= 0; index--) {
      if (!ids.has(queue[index])) queue.splice(index, 1);
    }
    const grid = computeWallGridGeometry(pledges.length, session);
    const activePledge = spotlight.status === 'spotlight' ? spotlight.pledge : null;
    const activeIndex = activePledge ? pledges.findIndex((pledge) => pledge.id === activePledge.id) : -1;
    if (spotlight.status === 'spotlight' && activeIndex >= 0 && session?.submission_type === 'textarea') {
      spotlight = { ...spotlight, pledge: pledges[activeIndex] };
    }
    const page = spotlight.status === 'landing' ? previous.page : activeIndex >= 0 ? Math.floor(activeIndex / grid.perPage) : Math.min(previous.page, grid.totalPages - 1);
    state.set({ session, pledges, page, spotlight });
    if (session) {
      const config = session.engagement_config;
      const thresholds = computeMilestoneThresholds(config.goal_target);
      if (initialized) {
        const crossed = thresholds.filter((value) => previous.pledges.length < value && value <= pledges.length && !celebrated.has(value));
        const milestone = detectCrossedMilestone(previous.pledges.length, pledges.length, config);
        if (milestone && crossed.includes(milestone.count)) {
          state.set({ celebration: milestone });
          state.timer('celebration', 5500, () => state.set({ celebration: null }));
        }
        if (config.goal_enabled && config.milestones_enabled) crossed.forEach((value) => celebrated.add(value));
      } else {
        thresholds.filter((value) => value <= pledges.length).forEach((value) => celebrated.add(value));
        initialized = true;
      }
    }
    selectSpotlight();
    scheduleTicker();
  }

  const sync = liveSession({
    id, ...ports,
    async load() {
      const [sessionResponse, pledgesResponse] = await Promise.all([
        ports.transport.request(`/api/sessions/${id}`),
        ports.transport.request(`/api/sessions/${id}/pledges`),
      ]);
      if (sessionResponse.status === 404) return null;
      const { session } = await responseData<{ session: SessionPublic }>(sessionResponse);
      const { pledges } = await responseData<{ pledges: PledgePublic[] }>(pledgesResponse);
      return { session, pledges };
    },
    loaded(data) {
      if (!data) {
        reconcile([], null);
        state.set({ loading: false, notFound: true });
        return;
      }
      reconcile(data.pledges, data.session);
      state.set({ loading: false, notFound: false, theme: appearance.resolve(data.session.default_theme) });
    },
    failed() {
      state.set({ loading: false });
    },
    status: (connectionStatus) => state.set({ connectionStatus }),
    receive(event) {
      const { pledges, session } = state.getSnapshot();
      if (event.type === 'session:deleted') {
        sync.invalidate();
        reconcile([], null);
        state.set({ notFound: true, loading: false });
      } else if (event.type === 'session:updated') {
        sync.invalidate();
        reconcile(pledges, event.session);
        state.set({ theme: appearance.resolve(event.session.default_theme) });
        // Previously hidden names are absent from public records until fetched again.
        if (!session || (event.session.submission_type === 'textarea' &&
          !session.show_pledge_names && event.session.show_pledge_names)) void sync.resync();
      } else if (event.type === 'pledge:deleted') {
        sync.invalidate();
        reconcile(pledges.filter((pledge) => pledge.id !== event.pledgeId));
        if (!session) void sync.resync();
      } else if ('pledge' in event && isVisiblePledge(event.pledge)) {
        const existed = pledges.some((pledge) => pledge.id === event.pledge.id);
        if (event.type === 'pledge:spotlight' || (event.type === 'pledge:created' && !existed)) {
          queue.push(event.pledge.id);
        }
        sync.invalidate();
        reconcile([...pledges.filter((pledge) => pledge.id !== event.pledge.id), event.pledge]);
        if (!session) void sync.resync();
      }
    },
  });

  function highlight(id: string) {
    state.set({ spotlight: { status: 'highlight', pledgeId: id } });
    state.timer('highlight', 3500, () => {
      const current = state.getSnapshot().spotlight;
      if (current.status === 'highlight' && current.pledgeId === id) {
        state.set({ spotlight: IDLE_SPOTLIGHT });
        selectSpotlight();
      }
    });
  }
  const actions = {
    resync: sync.resync,
    changeTheme(theme: ThemeMode) {
      appearance.set(theme);
      state.set({ theme });
    },
    setPage(next: number | ((page: number) => number)) {
      state.set({ page: typeof next === 'number' ? next : next(state.getSnapshot().page) });
    },
    replayLatest() {
      const latest = state.getSnapshot().pledges.at(-1);
      if (latest) {
        queue.push(latest.id);
        selectSpotlight();
      }
    },
    setPaused(paused: boolean) {
      state.set({ paused });
      schedulePage();
      scheduleTicker();
      if (paused) state.cancel('review-idle');
      else scheduleReviewIdle();
    },
    finishSpotlight(id: string, animate: boolean) {
      const current = state.getSnapshot().spotlight;
      if (current.status !== 'spotlight' || current.pledge.id !== id) return;
      state.cancel('spotlight');
      if (animate) state.set({ spotlight: { status: 'landing', pledgeId: id } });
      else highlight(id);
      selectSpotlight();
    },
    finishLanding(id: string) {
      const current = state.getSnapshot().spotlight;
      if (current.status !== 'landing' || current.pledgeId !== id) return;
      highlight(id);
      selectSpotlight();
    },
  };

  return {
    getSnapshot: state.getSnapshot, getServerSnapshot: state.getServerSnapshot, subscribe: state.subscribe, actions,
    start() {
      const stop = sync.start();
      return () => { stop(); state.stop(); };
    },
  };
}

export function wallCollagePage(pledges: PledgePublic[], grid: { cols: number; rows: number }, aspect: number) {
  return computeCollagePlacements(pledges.map((p) => p.id), grid.cols, grid.rows, aspect);
}
