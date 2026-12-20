import { NextResponse } from 'next/server';
import { getDashboardRole } from './dashboard-auth';
import { MAX_AUTH_BODY_BYTES, MAX_PLEDGE_BODY_BYTES, readJsonWithLimit } from './rate-limit';
import { REVIEW_CLIENT_HEADER } from './review';
import { sessionCore } from './session-core';

export function extractAdminToken(
  request: Request,
  options?: { allowQuery?: boolean; bodyToken?: string | null }
): string | null {
  const headerToken = request.headers.get('x-admin-token')?.trim();
  if (headerToken) return headerToken;

  if (options?.bodyToken?.trim()) {
    return options.bodyToken.trim();
  }

  if (options?.allowQuery) {
    const url = new URL(request.url);
    const queryToken = url.searchParams.get('token')?.trim();
    if (queryToken) return queryToken;
  }

  return null;
}

export async function getOrganizer(sessionId: string, request: Request,
  options?: { allowQuery?: boolean; bodyToken?: string | null }
) {
  const token = extractAdminToken(request, options);
  return sessionCore.admin(sessionId, { token, superAdmin: (await getDashboardRole(request)) === 'super-admin' });
}

export async function requireSessionAndAdmin(
  sessionId: string,
  request: Request,
  options?: { allowQuery?: boolean; bodyToken?: string | null; moderate?: boolean }
) {
  const organizer = await getOrganizer(sessionId, request, options);
  const access = await organizer.authorize();
  if (access.status === 'allowed') {
    // Older clients display a blank signature in place of the review text.
    if (options?.moderate && access.session.submission_type === 'textarea' && request.headers.get(REVIEW_CLIENT_HEADER) !== '1') {
      return { error: markPrivate(NextResponse.json(
        { error: 'Upgrade the app or open the web dashboard to moderate written reviews.' },
        { status: 409 }
      )) };
    }
    return { ...access, organizer, error: null };
  }

  const missing = access.status === 'missing';
  return {
    error: markPrivate(NextResponse.json(
      { error: missing ? 'Session not found' : 'Invalid or missing admin token' },
      { status: missing ? 404 : 401 }
    )),
  };
}

const BODY_LIMITS = {
  auth: ['WALLWISHES_AUTH_BODY_BYTES', MAX_AUTH_BODY_BYTES],
  pledge: ['WALLWISHES_PLEDGE_BODY_BYTES', MAX_PLEDGE_BODY_BYTES],
  // Event and kiosk logos plus the wall and kiosk backgrounds, encoded as data URLs.
  session: ['WALLWISHES_SESSION_BODY_BYTES', 12 * 1024 * 1024],
  backup: ['WALLWISHES_BACKUP_BODY_BYTES', 25 * 1024 * 1024],
} as const;

export function readRouteJson(request: Request, tier: keyof typeof BODY_LIMITS) {
  const [name, fallback] = BODY_LIMITS[tier];
  const limit = Number(process.env[name]);
  return readJsonWithLimit(request, Number.isSafeInteger(limit) && limit > 0 ? limit : fallback);
}

export function privateRoute<Args extends unknown[]>(
  handle: (...args: Args) => Response | Promise<Response>
) {
  return async (...args: Args) => markPrivate(await handle(...args));
}

export function markPrivate<T extends Response>(response: T): T {
  response.headers.set('Cache-Control', 'no-store');
  return response;
}
