'use client';

import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { useAppTheme } from '@/components/AppThemeProvider';
import { createIndexedDbQueueStorage } from '../offline-queue';
import { saveRecentSession } from '../recent-sessions';
import type { SessionPublic, SSEEventPayload, ThemeMode } from '../types';
import { withBasePath } from '../url';
import { createAdminController } from './admin';
import { createKeepsakeController } from './keepsake';
import { createKioskController } from './kiosk';
import type { ScreenPorts } from './runtime';
import { readSessionThemeOverride, setSessionThemeOverride } from './theme';
import { createWallController } from './wall';

const ports: ScreenPorts = {
  transport: {
    request: (path, init) => fetch(withBasePath(path), init),
    subscribe(path, handlers) {
      const source = new EventSource(withBasePath(path));
      source.onopen = handlers.open;
      source.onerror = handlers.error;
      const events = [
        'connected', 'pledge:created', 'pledge:updated', 'pledge:deleted', 'pledge:spotlight',
        'session:updated', 'session:deleted', 'stream:revoked',
      ];
      for (const type of events) source.addEventListener(type, (message: MessageEvent) => {
        try {
          const event = JSON.parse(message.data) as SSEEventPayload;
          if (event?.type === type) handlers.event(event);
          if (type === 'session:deleted' || type === 'stream:revoked') source.close();
        } catch {
          // Ignore malformed event data.
        }
      });
      return () => source.close();
    },
  },
  storage: {
    getTheme: readSessionThemeOverride,
    setTheme: setSessionThemeOverride,
  },
  clock: {
    now: Date.now,
    schedule(delay, run) {
      const timer = setTimeout(run, delay);
      return () => clearTimeout(timer);
    },
  },
};

function useScreen<State>(controller: {
  start(): () => void;
  subscribe(listener: () => void): () => void;
  getSnapshot(): State;
  getServerSnapshot(): State;
}, enabled = true) {
  useEffect(() => enabled ? controller.start() : undefined, [controller, enabled]);
  return useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getServerSnapshot);
}

function useSessionAppearance(id: string, session: SessionPublic | null, mode: ThemeMode, remember = false) {
  const { setScreenTheme } = useAppTheme();
  const seedColor = session?.seed_color;
  const title = session?.title;
  useEffect(() => {
    if (!seedColor) return;
    return setScreenTheme({ mode, seedColor });
  }, [setScreenTheme, seedColor, mode]);
  useEffect(() => {
    if (!remember || !title || !seedColor) return;
    saveRecentSession({ sessionId: id, title, seedColor, lastVisitedAt: new Date().toISOString() });
  }, [remember, id, title, seedColor]);
}

export function useWallScreen(id: string) {
  const controller = useMemo(() => createWallController(id, ports), [id]);
  const state = useScreen(controller);
  useSessionAppearance(id, state.session, state.theme, true);
  return { ...state, actions: controller.actions };
}

export function useKioskScreen(id: string) {
  const controller = useMemo(() => createKioskController(id, ports, createIndexedDbQueueStorage()), [id]);
  const state = useScreen(controller);
  useSessionAppearance(id, state.session, state.theme, true);
  useEffect(() => {
    const { actions } = controller;
    const online = () => { actions.setOnline(true); void actions.syncQueue(); };
    const offline = () => actions.setOnline(false);
    actions.setOnline(navigator.onLine);
    window.addEventListener('online', online);
    window.addEventListener('offline', offline);
    const activityEvents = ['pointerdown', 'keydown', 'touchstart', 'input'] as const;
    for (const event of activityEvents) window.addEventListener(event, actions.activity, { passive: true });
    return () => {
      window.removeEventListener('online', online);
      window.removeEventListener('offline', offline);
      for (const event of activityEvents) window.removeEventListener(event, actions.activity);
    };
  }, [controller]);
  return { ...state, actions: controller.actions };
}

export function useKeepsakeScreen(id: string, pledgeId: string) {
  const controller = useMemo(() => createKeepsakeController(id, pledgeId, ports), [id, pledgeId]);
  const state = useScreen(controller);
  useSessionAppearance(id, state.session, state.theme);
  return { ...state, actions: controller.actions };
}

export function useAdminSyncScreen(id: string, token: string, authorized: boolean) {
  const controller = useMemo(() => createAdminController(id, token, ports), [id, token, authorized]);
  return useScreen(controller, authorized);
}
