import type { SSEEventPayload, ThemeMode } from '../types';
import { resolveSessionTheme } from './theme';

export interface TransportPort {
  request(path: string, init?: RequestInit): Promise<Response>;
  subscribe(path: string, handlers: {
    open(): void;
    error(): void;
    event(event: SSEEventPayload): void;
  }): () => void;
}

export interface StoragePort {
  getTheme(id: string): ThemeMode | null;
  setTheme(id: string, mode: ThemeMode | null): void;
}

export interface ClockPort {
  now(): number;
  schedule(delay: number, run: () => void): () => void;
}

export interface ScreenPorts {
  transport: TransportPort;
  storage: StoragePort;
  clock: ClockPort;
}

export type ConnectionStatus = 'connecting' | 'live' | 'reconnecting';

export function screenState<State extends object>(initial: State, clock: ClockPort) {
  let snapshot = initial;
  let generation = 0;
  const listeners = new Set<() => void>();
  const timers = new Map<string, () => void>();

  function cancel(key: string) {
    timers.get(key)?.();
    timers.delete(key);
  }

  return {
    getSnapshot: () => snapshot,
    getServerSnapshot: () => initial,
    generation: () => generation,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    set(patch: Partial<State>) {
      snapshot = { ...snapshot, ...patch };
      for (const listener of listeners) listener();
    },
    cancel,
    timer(key: string, delay: number, run: () => void) {
      cancel(key);
      timers.set(key, clock.schedule(delay, () => {
        timers.delete(key);
        run();
      }));
    },
    hasTimer: (key: string) => timers.has(key),
    stop() {
      generation++;
      for (const key of timers.keys()) cancel(key);
    },
  };
}

export function sessionAppearance(id: string, storage: StoragePort) {
  let previous: ThemeMode | null = null;
  return {
    resolve(defaultTheme: ThemeMode) {
      const result = resolveSessionTheme({
        defaultTheme, previousDefaultTheme: previous, storedOverride: storage.getTheme(id),
      });
      if (result.clearOverride) storage.setTheme(id, null);
      previous = defaultTheme;
      return result.nextMode;
    },
    set: (mode: ThemeMode) => storage.setTheme(id, mode),
  };
}

export function liveSession<Data>(options: {
  id: string;
  transport: TransportPort;
  clock: ClockPort;
  scope?: 'admin';
  load(): Promise<Data>;
  loaded(data: Data): void;
  failed(error: unknown): void;
  receive(event: SSEEventPayload): void;
  status(status: ConnectionStatus): void;
}) {
  let active = false;
  let generation = 0;
  let request = 0;
  let stopFallback: (() => void) | undefined;

  async function resync() {
    if (!active) return;
    const run = generation;
    const revision = ++request;
    try {
      const data = await options.load();
      if (active && generation === run && request === revision) options.loaded(data);
    } catch (error) {
      if (active && generation === run && request === revision) options.failed(error);
    }
  }

  function start() {
    active = true;
    const run = ++generation;
    options.status('connecting');
    const scope = options.scope ? '?scope=admin' : '';
    const stop = options.transport.subscribe(`/api/sessions/${options.id}/events${scope}`, {
      open() {
        if (generation !== run) return;
        options.status('live');
        void resync();
      },
      error() {
        if (generation === run) options.status('reconnecting');
      },
      event(event) {
        if (generation !== run) return;
        if (event.type !== 'connected') options.receive(event);
      },
    });

    function fallback() {
      stopFallback = options.clock.schedule(30_000, () => {
        void resync();
        fallback();
      });
    }
    fallback();
    void resync();
    return () => {
      if (generation !== run) return;
      active = false;
      generation++;
      stopFallback?.();
      stop();
    };
  }

  return { start, resync, invalidate: () => { request++; } };
}

export async function responseData<Data>(response: Response): Promise<Data> {
  const data = await response.json();
  if (!response.ok) throw new ScreenRequestError(response.status, data?.error ?? 'Request failed');
  return data as Data;
}

export class ScreenRequestError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
