import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { cookies, headers } from 'next/headers';

export type DashboardRole = 'organizer' | 'super-admin';

export const DASHBOARD_COOKIE = 'wallwishes_dashboard';
export const DASHBOARD_SESSION_SECONDS = 12 * 60 * 60;
export const DEFAULT_MOBILE_SESSION_SECONDS = 7 * 24 * 60 * 60;

function getPassword(role: DashboardRole) {
  const password = role === 'organizer'
    ? process.env.WALLWISHES_DASHBOARD_PASSWORD
    : process.env.WALLWISHES_SUPER_ADMIN_PASSWORD;
  return password?.trim() ? password : undefined;
}

export function isDashboardConfigured() {
  return Boolean(getPassword('organizer') || getPassword('super-admin'));
}

export function getMobileDashboardSessionSeconds(): number {
  const raw = process.env.WALLWISHES_MOBILE_SESSION_SECONDS?.trim();
  if (!raw) return DEFAULT_MOBILE_SESSION_SECONDS;
  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : DEFAULT_MOBILE_SESSION_SECONDS;
}

export function extractBearerToken(headerValue: string | null | undefined): string | null {
  if (!headerValue) return null;
  const match = headerValue.trim().match(/^bearer\s+(\S+)$/i);
  return match?.[1] ?? null;
}

function equal(left: string, right: string) {
  const digest = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(left), digest(right));
}

function sign(value: string, password: string) {
  return createHmac('sha256', password).update(`wallwishes-dashboard/v1:${value}`).digest('base64url');
}

export function verifyDashboardToken(
  token: string | null | undefined
): { role: DashboardRole; expiresAt: number } | null {
  const match = token?.trim().match(/^(organizer|super-admin)\.(\d{1,12})\.([\w-]{22})\.([\w-]{43})$/);
  if (!match) return null;

  const [, role, expires, nonce, signature] = match;
  const access = role as DashboardRole;
  const password = getPassword(access);
  const expiresAt = Number(expires);
  if (!password || !Number.isSafeInteger(expiresAt) || expiresAt <= Math.floor(Date.now() / 1000)) {
    return null;
  }

  return equal(signature, sign(`${role}.${expires}.${nonce}`, password))
    ? { role: access, expiresAt }
    : null;
}

export function startDashboardSessionWithMeta(
  attempt: string,
  ttlSeconds = DASHBOARD_SESSION_SECONDS
): { token: string; role: DashboardRole; expiresAt: string; maxAge: number } | null {
  // If both roles use the same password, it grants organizer access only.
  const roles: DashboardRole[] = ['organizer', 'super-admin'];
  for (const role of roles) {
    const password = getPassword(role);
    if (!password || !equal(attempt, password)) continue;

    const expires = Math.floor(Date.now() / 1000) + ttlSeconds;
    const value = `${role}.${expires}.${randomBytes(16).toString('base64url')}`;
    return {
      token: `${value}.${sign(value, password)}`,
      role,
      expiresAt: new Date(expires * 1000).toISOString(),
      maxAge: ttlSeconds,
    };
  }
  return null;
}

export function startDashboardSession(attempt: string) {
  return startDashboardSessionWithMeta(attempt)?.token ?? null;
}

function readCookieHeader(cookieHeader: string | null | undefined, name: string): string | undefined {
  if (!cookieHeader) return undefined;
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() === name) {
      const value = part.slice(eq + 1).trim();
      try {
        return decodeURIComponent(value);
      } catch {
        return value;
      }
    }
  }
  return undefined;
}

export async function getDashboardSession(
  request?: Request
): Promise<{ role: DashboardRole; expiresAt: string } | null> {
  const reqBearer = extractBearerToken(request?.headers.get('authorization'));
  if (reqBearer) {
    const verified = verifyDashboardToken(reqBearer);
    return verified ? { role: verified.role, expiresAt: new Date(verified.expiresAt * 1000).toISOString() } : null;
  }

  try {
    const storeBearer = extractBearerToken((await headers()).get('authorization'));
    if (storeBearer) {
      const verified = verifyDashboardToken(storeBearer);
      return verified ? { role: verified.role, expiresAt: new Date(verified.expiresAt * 1000).toISOString() } : null;
    }
  } catch {
    // Outside Next.js request context (e.g., direct route unit tests).
  }

  let cookieToken: string | undefined;
  try {
    cookieToken = (await cookies()).get(DASHBOARD_COOKIE)?.value;
  } catch {
    cookieToken = readCookieHeader(request?.headers.get('cookie'), DASHBOARD_COOKIE);
  }

  const verified = verifyDashboardToken(cookieToken);
  return verified ? { role: verified.role, expiresAt: new Date(verified.expiresAt * 1000).toISOString() } : null;
}

export async function getDashboardRole(request?: Request): Promise<DashboardRole | null> {
  return (await getDashboardSession(request))?.role ?? null;
}

export async function requireDashboardSession(request?: Request) {
  if (await getDashboardSession(request)) return null;

  const configured = isDashboardConfigured();
  return Response.json({
    error: configured ? 'Sign in to the dashboard first' : 'Set a dashboard password to enable access',
  }, {
    status: configured ? 401 : 503,
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function requireSuperAdmin(request?: Request) {
  if (await getDashboardRole(request) === 'super-admin') return null;
  return Response.json({ error: 'Super-admin access required' }, {
    status: 403,
    headers: { 'Cache-Control': 'no-store' },
  });
}
