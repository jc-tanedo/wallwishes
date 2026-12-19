import { classifyPledgeSubmitOutcome, createOfflinePledgeQueue, type OfflineQueueStorage, type QueuedPledgePayload } from '../offline-queue';
import { buildSanitizedSignatureSvg, createEmptySignature } from '../signature';
import { toPublicPledge, type PledgePublic, type SessionPublic, type ThemeMode } from '../types';
import { liveSession, responseData, screenState, sessionAppearance, type ScreenPorts } from './runtime';

export function createKioskController(id: string, ports: ScreenPorts, storage: OfflineQueueStorage) {
  const appearance = sessionAppearance(id, ports.storage);
  const queue = createOfflinePledgeQueue(storage, { now: ports.clock.now });
  const state = screenState({
    session: null as SessionPublic | null,
    loading: true,
    notFound: false,
    theme: 'light' as ThemeMode,
    submitting: false,
    submittedPledge: null as PledgePublic | null,
    submittedOffline: false,
    countdown: 0,
    countdownPaused: false,
    resetVersion: 0,
    syncingQueue: false,
    queuedCount: 0,
    isOnline: true,
    unlockedLocally: false,
    attractVisible: false,
  }, ports.clock);
  let idleSuspended = false;
  const path = `/api/sessions/${id}`;

  function reset() {
    state.cancel('receipt');
    state.set({
      submittedPledge: null, submittedOffline: false, countdown: 0, countdownPaused: false,
      resetVersion: state.getSnapshot().resetVersion + 1,
    });
    activity();
  }

  function activity() {
    state.cancel('idle');
    const { session, attractVisible, submittedPledge, submitting } = state.getSnapshot();
    if (!session?.kiosk_config.attract_enabled || idleSuspended || attractVisible || submittedPledge || submitting) return;
    state.timer('idle', session.kiosk_config.attract_idle_seconds * 1000, () => {
      state.set({ attractVisible: true });
      reset();
    });
  }

  function scheduleCountdown() {
    state.cancel('receipt');
    const { submittedPledge, countdownPaused } = state.getSnapshot();
    if (!submittedPledge || countdownPaused) return;
    state.timer('receipt', 1000, () => {
      const countdown = state.getSnapshot().countdown - 1;
      if (countdown <= 0) reset();
      else {
        state.set({ countdown });
        scheduleCountdown();
      }
    });
  }

  function setSession(session: SessionPublic) {
    const current = state.getSnapshot();
    state.set({
      session, loading: false, notFound: false,
      theme: appearance.resolve(session.default_theme),
      unlockedLocally: session.kiosk_config.lock_enabled && current.unlockedLocally,
      attractVisible: session.kiosk_config.attract_enabled && current.attractVisible,
    });
    activity();
  }

  const sync = liveSession({
    id, ...ports,
    async load() {
      const response = await ports.transport.request(path);
      if (response.status === 404) return null;
      return (await responseData<{ session: SessionPublic }>(response)).session;
    },
    loaded(session) {
      if (session) setSession(session);
      else {
        state.set({ session: null, notFound: true, loading: false });
        state.cancel('idle');
      }
    },
    failed: () => state.set({ loading: false }),
    status: () => {},
    receive(event) {
      if (event.type === 'session:deleted') {
        sync.invalidate();
        state.set({ session: null, notFound: true, loading: false });
        state.cancel('idle');
      } else if (event.type === 'session:updated') {
        sync.invalidate();
        setSession(event.session);
      } else {
        const { submittedPledge, submittedOffline } = state.getSnapshot();
        if (!submittedPledge || submittedOffline) return;
        if (event.type === 'pledge:updated' && event.pledge.id === submittedPledge.id) {
          state.set({ submittedPledge: event.pledge });
        } else if (event.type === 'pledge:deleted' && event.pledgeId === submittedPledge.id) {
          reset();
        }
      }
    },
  });

  async function send(payload: QueuedPledgePayload) {
    if (!state.getSnapshot().isOnline) return { outcome: 'retry' as const };
    let response: Response;
    try {
      response = await ports.transport.request(`${path}/pledges`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
      });
    } catch {
      return { outcome: 'retry' as const };
    }
    const outcome = classifyPledgeSubmitOutcome(response.status);
    const data = await response.json().catch(() => null) as { pledge?: PledgePublic; error?: string } | null;
    return { outcome, pledge: data?.pledge, error: data?.error };
  }

  function scheduleQueue() {
    state.cancel('queue');
    const { queuedCount, isOnline } = state.getSnapshot();
    if (queuedCount && isOnline) state.timer('queue', 15_000, () => { void syncQueue(); });
  }

  async function syncQueue() {
    const { isOnline, syncingQueue } = state.getSnapshot();
    if (!isOnline || syncingQueue) return 0;
    const run = state.generation();
    state.set({ syncingQueue: true });
    try {
      const result = await queue.sync(id, (item) => send(item.payload));
      if (state.generation() === run) state.set({ queuedCount: result.remaining });
      return result.synced;
    } catch {
      return 0;
    } finally {
      if (state.generation() === run) {
        state.set({ syncingQueue: false });
        scheduleQueue();
      }
    }
  }

  const actions = {
    resync: sync.resync,
    changeTheme(theme: ThemeMode) {
      appearance.set(theme);
      state.set({ theme });
    },
    activity,
    reset,
    suspendIdle(suspended: boolean) {
      idleSuspended = suspended;
      activity();
    },
    dismissAttract() {
      state.set({ attractVisible: false });
      activity();
    },
    pauseCountdown(paused: boolean) {
      state.set({ countdownPaused: paused });
      scheduleCountdown();
    },
    setOnline(isOnline: boolean) {
      state.set({ isOnline });
      scheduleQueue();
    },
    syncQueue,
    async submit(payload: QueuedPledgePayload) {
      const { session, submitting } = state.getSnapshot();
      if (!session || submitting) return null;
      const run = state.generation();
      state.set({ submitting: true });
      state.cancel('idle');
      try {
        const response = await send(payload);
        if (state.generation() !== run) return null;
        if (response.outcome === 'permanent-failure') return response.error || 'Could not submit your pledge';
        let pledge = response.pledge;
        const submittedOffline = response.outcome === 'retry';
        if (submittedOffline) {
          const { svg, strokeData } = payload.review_text?.trim()
            ? createEmptySignature()
            : buildSanitizedSignatureSvg(payload.paths, '#111827');
          const item = await queue.enqueue(id, payload);
          const items = await queue.list(id);
          if (state.generation() !== run) return null;
          state.set({ queuedCount: items.length });
          scheduleQueue();
          pledge = toPublicPledge({
            id: item.localId, session_id: id, name: payload.name, organization: payload.organization,
            message: payload.message, review_text: payload.review_text ?? null, rating: payload.rating ?? null,
            signature_svg: svg, signature_strokes: strokeData,
            is_hidden: session.require_moderation,
            moderation_status: session.require_moderation ? 'pending' : 'approved',
            created_at: new Date(item.queuedAt).toISOString(),
          }, session.show_pledge_names);
        }
        if (!pledge) return 'Could not read the pledge receipt';
        state.set({ submittedPledge: pledge, submittedOffline, countdown: session.kiosk_reset_seconds, countdownPaused: false });
        scheduleCountdown();
        return null;
      } catch {
        return 'Could not save your pledge. Please try again.';
      } finally {
        if (state.generation() === run) {
          state.set({ submitting: false });
          activity();
        }
      }
    },
    lock() {
      state.set({ unlockedLocally: false });
    },
    beginLongPress(onUnlock: () => void) {
      state.timer('unlock', 2500, () => {
        const config = state.getSnapshot().session?.kiosk_config;
        if (!config?.lock_enabled || config.has_unlock_pin) return;
        state.set({ unlockedLocally: true });
        onUnlock();
      });
    },
    cancelLongPress() {
      const pending = state.hasTimer('unlock');
      state.cancel('unlock');
      return pending;
    },
    async verifyPin(pin: string) {
      const run = state.generation();
      try {
        const response = await ports.transport.request(`${path}/verify-kiosk-pin`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: pin.trim() }),
        });
        await responseData(response);
        if (state.generation() === run) state.set({ unlockedLocally: true });
        return null;
      } catch (error) {
        return error instanceof Error && 'status' in error ? error.message : 'Connect to the network to verify the PIN.';
      }
    },
  };

  return {
    getSnapshot: state.getSnapshot, getServerSnapshot: state.getServerSnapshot, subscribe: state.subscribe, actions,
    start() {
      const stop = sync.start();
      const run = state.generation();
      void queue.list(id).then((items) => {
        if (state.generation() === run) {
          state.set({ queuedCount: items.length });
          void syncQueue();
        }
      }).catch(() => {});
      return () => { stop(); state.stop(); };
    },
  };
}
