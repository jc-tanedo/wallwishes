export const MAX_PLEDGE_BODY_BYTES = 1_048_576;
export const MAX_AUTH_BODY_BYTES = 4_096;

const DEFAULT_AUTH_RATE_LIMIT_MAX = 10;
const DEFAULT_AUTH_RATE_LIMIT_WINDOW_SECONDS = 900;
const DEFAULT_PLEDGE_RATE_LIMIT_MAX = 60;
const DEFAULT_PLEDGE_RATE_LIMIT_WINDOW_SECONDS = 60;
const DEFAULT_MAX_ENTRIES = 10_000;

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export interface RateLimiter {
  check: (key: string, limit: number, windowMs: number) => RateLimitResult;
  record: (key: string, windowMs: number) => void;
  consume: (key: string, limit: number, windowMs: number) => RateLimitResult;
  reset: (key: string) => void;
  clear: () => void;
}

export function createRateLimiter(options?: {
  now?: () => number;
  maxEntries?: number;
}): RateLimiter {
  const now = options?.now ?? (() => Date.now());
  const maxEntries = options?.maxEntries ?? DEFAULT_MAX_ENTRIES;
  const store = new Map<string, number[]>();

  function getActiveTimestamps(key: string, windowMs: number, currentNow: number): number[] {
    const existing = store.get(key);
    if (!existing || existing.length === 0) return [];
    const cutoff = currentNow - windowMs;
    const active = existing.filter((ts) => ts > cutoff);
    if (active.length === 0) {
      store.delete(key);
      return [];
    }
    if (active.length !== existing.length) {
      store.set(key, active);
    }
    return active;
  }

  function check(key: string, limit: number, windowMs: number): RateLimitResult {
    if (limit <= 0) {
      return { allowed: true, remaining: Infinity, retryAfterSeconds: 0 };
    }
    const currentNow = now();
    const active = getActiveTimestamps(key, windowMs, currentNow);
    const remaining = Math.max(0, limit - active.length);
    if (active.length >= limit) {
      const retryMs = Math.max(1, active[0] + windowMs - currentNow);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.ceil(retryMs / 1000),
      };
    }
    return { allowed: true, remaining, retryAfterSeconds: 0 };
  }

  function record(key: string, windowMs: number): void {
    const currentNow = now();
    const active = getActiveTimestamps(key, windowMs, currentNow);
    const updated = [...active, currentNow];
    // Re-insert so Map iteration order tracks most-recently-active keys for eviction.
    store.delete(key);
    store.set(key, updated);

    while (store.size > maxEntries) {
      const oldestKey = store.keys().next().value;
      if (oldestKey === undefined) break;
      store.delete(oldestKey);
    }
  }

  function consume(key: string, limit: number, windowMs: number): RateLimitResult {
    if (limit <= 0) {
      return { allowed: true, remaining: Infinity, retryAfterSeconds: 0 };
    }
    const status = check(key, limit, windowMs);
    if (!status.allowed) {
      return status;
    }
    record(key, windowMs);
    return {
      allowed: true,
      remaining: Math.max(0, status.remaining - 1),
      retryAfterSeconds: 0,
    };
  }

  function reset(key: string): void {
    store.delete(key);
  }

  function clear(): void {
    store.clear();
  }

  return { check, record, consume, reset, clear };
}

const globalForRateLimit = globalThis as typeof globalThis & {
  __wallwishesRateLimiters?: {
    auth: RateLimiter;
    pledge: RateLimiter;
  };
};

function getGlobalLimiters() {
  if (!globalForRateLimit.__wallwishesRateLimiters) {
    globalForRateLimit.__wallwishesRateLimiters = {
      auth: createRateLimiter(),
      pledge: createRateLimiter(),
    };
  }
  return globalForRateLimit.__wallwishesRateLimiters;
}

function readLimitEnv(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

function readWindowSecondsEnv(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : fallback;
}

export function getClientIp(request: Request): string {
  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;

  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  if (forwarded) return forwarded;

  return 'unknown';
}

export function checkAuthRateLimit(ip: string): RateLimitResult {
  const max = readLimitEnv('WALLWISHES_AUTH_RATE_LIMIT_MAX', DEFAULT_AUTH_RATE_LIMIT_MAX);
  const windowMs = readWindowSecondsEnv(
    'WALLWISHES_AUTH_RATE_LIMIT_WINDOW_SECONDS',
    DEFAULT_AUTH_RATE_LIMIT_WINDOW_SECONDS
  ) * 1000;
  return getGlobalLimiters().auth.check(ip, max, windowMs);
}

export function recordAuthFailure(ip: string): void {
  const max = readLimitEnv('WALLWISHES_AUTH_RATE_LIMIT_MAX', DEFAULT_AUTH_RATE_LIMIT_MAX);
  if (max <= 0) return;
  const windowMs = readWindowSecondsEnv(
    'WALLWISHES_AUTH_RATE_LIMIT_WINDOW_SECONDS',
    DEFAULT_AUTH_RATE_LIMIT_WINDOW_SECONDS
  ) * 1000;
  getGlobalLimiters().auth.record(ip, windowMs);
}

export function resetAuthRateLimit(ip: string): void {
  getGlobalLimiters().auth.reset(ip);
}

export function consumePledgeRateLimit(ip: string): RateLimitResult {
  const max = readLimitEnv('WALLWISHES_PLEDGE_RATE_LIMIT_MAX', DEFAULT_PLEDGE_RATE_LIMIT_MAX);
  const windowMs = readWindowSecondsEnv(
    'WALLWISHES_PLEDGE_RATE_LIMIT_WINDOW_SECONDS',
    DEFAULT_PLEDGE_RATE_LIMIT_WINDOW_SECONDS
  ) * 1000;
  return getGlobalLimiters().pledge.consume(ip, max, windowMs);
}

export function resetAllRateLimiters(): void {
  const limiters = getGlobalLimiters();
  limiters.auth.clear();
  limiters.pledge.clear();
}

export type JsonBodyResult =
  | { ok: true; data: unknown }
  | { ok: false; status: 400 | 413; error: string };

export async function readJsonWithLimit(
  request: Request,
  maxBytes: number
): Promise<JsonBodyResult> {
  const contentLengthHeader = request.headers.get('content-length');
  if (contentLengthHeader) {
    const declaredBytes = Number.parseInt(contentLengthHeader, 10);
    if (Number.isFinite(declaredBytes) && declaredBytes > maxBytes) {
      return { ok: false, status: 413, error: 'Request payload is too large.' };
    }
  }

  if (!request.body) {
    return { ok: false, status: 400, error: 'Invalid JSON payload' };
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => {});
        return { ok: false, status: 413, error: 'Request payload is too large.' };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, status: 400, error: 'Could not read request body' };
  }

  if (totalBytes === 0) {
    return { ok: false, status: 400, error: 'Empty request body' };
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    const text = new TextDecoder('utf-8').decode(combined);
    return { ok: true, data: JSON.parse(text) };
  } catch {
    return { ok: false, status: 400, error: 'Invalid JSON payload' };
  }
}
