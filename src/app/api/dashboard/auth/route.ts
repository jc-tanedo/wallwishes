import { readRouteJson, privateRoute } from '@/lib/route-guard';
import { NextResponse } from 'next/server';
import {
  DASHBOARD_COOKIE,
  DASHBOARD_SESSION_SECONDS,
  getDashboardSession,
  getMobileDashboardSessionSeconds,
  isDashboardConfigured,
  startDashboardSessionWithMeta,
} from '@/lib/dashboard-auth';
import {
  checkAuthRateLimit,
  getClientIp,
  recordAuthFailure,
  resetAuthRateLimit,
} from '@/lib/rate-limit';
import { BASE_PATH } from '@/lib/url';

const headers = { 'Cache-Control': 'no-store' };

function cookieOptions(request: Request) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: new URL(request.url).protocol === 'https:' ||
      request.headers.get('x-forwarded-proto')?.split(',')[0].trim() === 'https',
    path: BASE_PATH || '/',
  };
}

async function handleGET(request: Request) {
  if (!isDashboardConfigured()) {
    return NextResponse.json(
      { authenticated: false, configured: false, error: 'Dashboard access has not been configured.' },
      { status: 503, headers }
    );
  }

  const session = await getDashboardSession(request);
  if (session) {
    return NextResponse.json(
      { authenticated: true, role: session.role, expiresAt: session.expiresAt },
      { status: 200, headers }
    );
  }

  return NextResponse.json(
    { authenticated: false, configured: true, error: 'Sign in to the dashboard first' },
    { status: 401, headers }
  );
}

async function handlePOST(request: Request) {
  if (!isDashboardConfigured()) {
    return NextResponse.json({ error: 'Dashboard access has not been configured.' }, { status: 503, headers });
  }

  const mediaType = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (mediaType !== 'application/json') {
    return NextResponse.json({ error: 'Submit the dashboard sign-in form.' }, { status: 415, headers });
  }

  const ip = getClientIp(request);
  const rate = checkAuthRateLimit(ip);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Too many sign-in attempts. Please wait a few minutes and try again.' },
      { status: 429, headers: { ...headers, 'Retry-After': String(rate.retryAfterSeconds) } }
    );
  }

  const bodyResult = await readRouteJson(request, 'auth');
  if (!bodyResult.ok && bodyResult.status === 413) {
    return NextResponse.json({ error: bodyResult.error }, { status: 413, headers });
  }

  const body: unknown = bodyResult.ok ? bodyResult.data : null;
  const password = body && typeof body === 'object' && 'password' in body ? body.password : null;
  const client = body && typeof body === 'object' && 'client' in body ? body.client : undefined;
  const isMobile = client === 'mobile';
  const ttlSeconds = isMobile ? getMobileDashboardSessionSeconds() : DASHBOARD_SESSION_SECONDS;

  const meta = typeof password === 'string' && password.length <= 1024
    ? startDashboardSessionWithMeta(password, ttlSeconds)
    : null;
  if (!meta) {
    recordAuthFailure(ip);
    return NextResponse.json({ error: 'That password didn’t match. Please try again.' }, { status: 401, headers });
  }

  resetAuthRateLimit(ip);
  const payload = isMobile
    ? { ok: true, role: meta.role, token: meta.token, expiresAt: meta.expiresAt }
    : { ok: true, role: meta.role, expiresAt: meta.expiresAt };
  const response = NextResponse.json(payload, { headers });
  response.cookies.set(DASHBOARD_COOKIE, meta.token, { ...cookieOptions(request), maxAge: meta.maxAge });
  return response;
}

async function handleDELETE(request: Request) {
  const response = NextResponse.json({ ok: true }, { headers });
  response.cookies.set(DASHBOARD_COOKIE, '', { ...cookieOptions(request), maxAge: 0 });
  return response;
}

export const GET = privateRoute(handleGET);
export const POST = privateRoute(handlePOST);
export const DELETE = privateRoute(handleDELETE);
