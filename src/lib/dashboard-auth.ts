import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';

export type DashboardRole = 'organizer' | 'super-admin';

export const DASHBOARD_COOKIE = 'wallwishes_dashboard';
export const DASHBOARD_SESSION_SECONDS = 12 * 60 * 60;

function getPassword(role: DashboardRole) {
  const password = role === 'organizer'
    ? process.env.WALLWISHES_DASHBOARD_PASSWORD
    : process.env.WALLWISHES_SUPER_ADMIN_PASSWORD;
  return password?.trim() ? password : undefined;
}

export function isDashboardConfigured() {
  return Boolean(getPassword('organizer') || getPassword('super-admin'));
}

function equal(left: string, right: string) {
  const digest = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(left), digest(right));
}

function sign(value: string, password: string) {
  return createHmac('sha256', password).update(`wallwishes-dashboard/v1:${value}`).digest('base64url');
}

export function startDashboardSession(attempt: string) {
  // If both roles use the same password, it grants organizer access only.
  const roles: DashboardRole[] = ['organizer', 'super-admin'];
  for (const role of roles) {
    const password = getPassword(role);
    if (!password || !equal(attempt, password)) continue;

    const expires = Math.floor(Date.now() / 1000) + DASHBOARD_SESSION_SECONDS;
    const value = `${role}.${expires}.${randomBytes(16).toString('base64url')}`;
    return `${value}.${sign(value, password)}`;
  }
  return null;
}

export async function getDashboardRole(): Promise<DashboardRole | null> {
  const token = (await cookies()).get(DASHBOARD_COOKIE)?.value;
  const match = token?.match(/^(organizer|super-admin)\.(\d{1,12})\.([\w-]{22})\.([\w-]{43})$/);
  if (!match) return null;

  const [, role, expires, nonce, signature] = match;
  const access = role as DashboardRole;
  const password = getPassword(access);
  if (!password || Number(expires) <= Math.floor(Date.now() / 1000)) return null;

  return equal(signature, sign(`${role}.${expires}.${nonce}`, password)) ? access : null;
}

export async function requireDashboardSession() {
  if (await getDashboardRole()) return null;

  const configured = isDashboardConfigured();
  return Response.json({
    error: configured ? 'Sign in to the dashboard first' : 'Set a dashboard password to enable access',
  }, {
    status: configured ? 401 : 503,
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function requireSuperAdmin() {
  if (await getDashboardRole() === 'super-admin') return null;
  return Response.json({ error: 'Super-admin access required' }, {
    status: 403,
    headers: { 'Cache-Control': 'no-store' },
  });
}
