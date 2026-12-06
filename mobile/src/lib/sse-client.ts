import type { TransportPort } from '@wallwishes/live-session/runtime';
import type { SSEEventPayload } from '@wallwishes/types';

export interface ParsedSseFrame {
  event?: string;
  id?: string;
  data: string;
}

export interface SseXhrLike {
  readyState: number;
  status: number;
  responseText: string;
  onreadystatechange: (() => void) | null;
  onprogress: (() => void) | null;
  onerror: (() => void) | null;
  onload: (() => void) | null;
  onabort?: (() => void) | null;
  open(method: string, url: string, async?: boolean): void;
  setRequestHeader(name: string, value: string): void;
  send(body?: unknown): void;
  abort(): void;
}

export interface MobileSseTransportOptions {
  baseUrl: string;
  adminToken?: string;
  bearerToken?: string;
  getAuthHeaders?: () => Record<string, string> | Promise<Record<string, string>>;
  fetchImpl?: typeof fetch;
  createXhr?: () => SseXhrLike;
  initialRetryMs?: number;
  maxRetryMs?: number;
  schedule?: (delayMs: number, run: () => void) => () => void;
}

function defaultSchedule(delayMs: number, run: () => void): () => void {
  const handle = setTimeout(run, delayMs);
  return () => clearTimeout(handle);
}

function resolveEndpointUrl(baseUrl: string, path: string): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${cleanBase}${cleanPath}`;
}

function parseSingleSseBlock(block: string): ParsedSseFrame | null {
  const lines = block.split('\n');
  const dataLines: string[] = [];
  let eventName: string | undefined;
  let id: string | undefined;

  for (const line of lines) {
    if (!line || line.startsWith(':')) continue;
    const colonIndex = line.indexOf(':');
    const field = colonIndex === -1 ? line : line.slice(0, colonIndex);
    const rawValue = colonIndex === -1 ? '' : line.slice(colonIndex + 1);
    const value = rawValue.startsWith(' ') ? rawValue.slice(1) : rawValue;

    if (field === 'data') {
      dataLines.push(value);
    } else if (field === 'event') {
      eventName = value;
    } else if (field === 'id') {
      id = value;
    }
  }

  if (dataLines.length === 0) return null;

  return {
    ...(eventName !== undefined ? { event: eventName } : {}),
    ...(id !== undefined ? { id } : {}),
    data: dataLines.join('\n'),
  };
}

export function parseSseFrames(
  chunk: string,
  previousRemainder = ''
): { frames: ParsedSseFrame[]; remainder: string } {
  const combined = previousRemainder + chunk;
  // Preserve a lone trailing '\r' so '\r\n' split across chunks is normalized cleanly.
  const normalized = combined.replace(/\r\n/g, '\n').replace(/\r(?=.)/g, '\n');
  const parts = normalized.split('\n\n');
  const remainder = parts.pop() ?? '';
  const frames: ParsedSseFrame[] = [];

  for (const part of parts) {
    const parsed = parseSingleSseBlock(part);
    if (parsed) frames.push(parsed);
  }

  return { frames, remainder };
}

export function createMobileSseTransport(options: MobileSseTransportOptions): TransportPort {
  const fetchImpl = options.fetchImpl ?? fetch;
  const createXhr =
    options.createXhr ??
    (() => {
      if (typeof XMLHttpRequest === 'undefined') {
        throw new Error('XMLHttpRequest is unavailable in this environment');
      }
      return new XMLHttpRequest() as unknown as SseXhrLike;
    });
  const initialRetryMs = options.initialRetryMs ?? 1_000;
  const maxRetryMs = options.maxRetryMs ?? 30_000;
  const schedule = options.schedule ?? defaultSchedule;

  function resolveStaticHeaders(): Record<string, string> {
    const headers: Record<string, string> = {};
    if (options.adminToken?.trim()) {
      headers['x-admin-token'] = options.adminToken.trim();
    }
    if (options.bearerToken?.trim()) {
      headers['Authorization'] = `Bearer ${options.bearerToken.trim()}`;
    }
    return headers;
  }

  function resolveHeaders(): Record<string, string> | Promise<Record<string, string>> {
    const base = resolveStaticHeaders();
    if (!options.getAuthHeaders) return base;
    const dynamic = options.getAuthHeaders();
    if (dynamic instanceof Promise) {
      return dynamic.then((resolved) => {
        const merged = { ...base };
        for (const [key, value] of Object.entries(resolved)) {
          if (value) merged[key] = value;
        }
        return merged;
      });
    }
    for (const [key, value] of Object.entries(dynamic)) {
      if (value) base[key] = value;
    }
    return base;
  }

  return {
    async request(path, init) {
      const url = resolveEndpointUrl(options.baseUrl, path);
      const headers = new Headers(init?.headers);
      const authHeaders = await resolveHeaders();
      for (const [key, value] of Object.entries(authHeaders)) {
        if (!headers.has(key)) headers.set(key, value);
      }
      return fetchImpl(url, { ...init, headers });
    },

    subscribe(path, handlers) {
      const url = resolveEndpointUrl(options.baseUrl, path);
      let stopped = false;
      let attempt = 0;
      let activeXhr: SseXhrLike | null = null;
      let cancelRetry: (() => void) | null = null;

      function clearRetry() {
        cancelRetry?.();
        cancelRetry = null;
      }

      function scheduleReconnect() {
        if (stopped || cancelRetry) return;
        const delay = Math.min(maxRetryMs, initialRetryMs * 2 ** attempt);
        attempt++;
        cancelRetry = schedule(delay, () => {
          cancelRetry = null;
          if (!stopped) connect();
        });
      }

      function detachXhr(xhr: SseXhrLike) {
        xhr.onreadystatechange = null;
        xhr.onprogress = null;
        xhr.onerror = null;
        xhr.onload = null;
        xhr.onabort = null;
      }

      function openXhr(authHeaders: Record<string, string>) {
        if (stopped) return;

        const xhr = createXhr();
        activeXhr = xhr;
        let opened = false;
        let errored = false;
        let cursor = 0;
        let remainder = '';

        function notifyErrorOnce() {
          if (!errored) {
            errored = true;
            handlers.error();
          }
        }

        function consumeBuffer() {
          if (stopped || activeXhr !== xhr) return;
          if (xhr.readyState < 2) return;

          if (xhr.status >= 400) {
            const terminalStatus =
              xhr.status === 401 || xhr.status === 403 || xhr.status === 404;
            detachXhr(xhr);
            xhr.abort();
            activeXhr = null;
            if (terminalStatus) stopped = true;
            notifyErrorOnce();
            if (!terminalStatus) scheduleReconnect();
            return;
          }

          if (xhr.status >= 200 && xhr.status < 300) {
            if (!opened) {
              opened = true;
              attempt = 0;
              handlers.open();
            }

            const text = xhr.responseText ?? '';
            if (text.length > cursor) {
              const chunk = text.slice(cursor);
              cursor = text.length;
              const parsed = parseSseFrames(chunk, remainder);
              remainder = parsed.remainder;

              for (const frame of parsed.frames) {
                if (stopped) return;
                let payload: SSEEventPayload;
                try {
                  payload = JSON.parse(frame.data) as SSEEventPayload;
                } catch {
                  continue;
                }
                handlers.event(payload);
                if (payload.type === 'stream:revoked' || payload.type === 'session:deleted') {
                  stopped = true;
                  clearRetry();
                  detachXhr(xhr);
                  xhr.abort();
                  activeXhr = null;
                  return;
                }
              }
            }
          }
        }

        function handleUnexpectedEnd() {
          if (stopped || activeXhr !== xhr) return;
          detachXhr(xhr);
          activeXhr = null;
          notifyErrorOnce();
          scheduleReconnect();
        }

        xhr.onreadystatechange = () => {
          consumeBuffer();
          if (!stopped && activeXhr === xhr && xhr.readyState === 4) {
            handleUnexpectedEnd();
          }
        };
        xhr.onprogress = () => {
          consumeBuffer();
        };
        xhr.onerror = () => {
          handleUnexpectedEnd();
        };
        xhr.onload = () => {
          consumeBuffer();
          if (!stopped && activeXhr === xhr) {
            handleUnexpectedEnd();
          }
        };

        xhr.open('GET', url, true);
        xhr.setRequestHeader('Accept', 'text/event-stream');
        xhr.setRequestHeader('Cache-Control', 'no-cache');
        for (const [key, value] of Object.entries(authHeaders)) {
          xhr.setRequestHeader(key, value);
        }
        xhr.send();
      }

      function connect() {
        if (stopped) return;
        let maybePromise: Record<string, string> | Promise<Record<string, string>>;
        try {
          maybePromise = resolveHeaders();
        } catch {
          if (!stopped) {
            handlers.error();
            scheduleReconnect();
          }
          return;
        }
        if (maybePromise instanceof Promise) {
          void maybePromise.then(
            (headers) => openXhr(headers),
            () => {
              if (!stopped) {
                handlers.error();
                scheduleReconnect();
              }
            }
          );
          return;
        }
        openXhr(maybePromise);
      }

      connect();

      return () => {
        stopped = true;
        clearRetry();
        if (activeXhr) {
          const xhr = activeXhr;
          activeXhr = null;
          detachXhr(xhr);
          xhr.abort();
        }
      };
    },
  };
}
