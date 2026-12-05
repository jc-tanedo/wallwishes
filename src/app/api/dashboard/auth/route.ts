import { readRouteJson, privateRoute } from '@/lib/route-guard';
import { NextResponse, type NextRequest } from 'next/server';
import {
  DASHBOARD_COOKIE,
  DASHBOARD_SESSION_SECONDS,
  isDashboardConfigured,
  startDashboardSession,
} from '@/lib/dashboard-auth';
import {
  checkAuthRateLimit,
  getClientIp,
  recordAuthFailure,
  resetAuthRateLimit,
} from '@/lib/rate-limit';
import { BASE_PATH } from '@/lib/url';

const headers = { 'Cache-Control': 'no-store' };

function cookieOptions(request: NextRequest) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: request.nextUrl.protocol === 'https:' ||
      request.headers.get('x-forwarded-proto')?.split(',')[0].trim() === 'https',
    path: BASE_PATH || '/',
  };
}

async function handlePOST(request: NextRequest) {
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
  const token = typeof password === 'string' && password.length <= 1024
    ? startDashboardSession(password)
    : null;
  if (!token) {
    recordAuthFailure(ip);
    return NextResponse.json({ error: 'That password didn’t match. Please try again.' }, { status: 401, headers });
  }

  resetAuthRateLimit(ip);
  const response = NextResponse.json({ ok: true }, { headers });
  response.cookies.set(DASHBOARD_COOKIE, token, { ...cookieOptions(request), maxAge: DASHBOARD_SESSION_SECONDS });
  return response;
}

async function handleDELETE(request: NextRequest) {
  const response = NextResponse.json({ ok: true }, { headers });
  response.cookies.set(DASHBOARD_COOKIE, '', { ...cookieOptions(request), maxAge: 0 });
  return response;
}

export const POST = privateRoute(handlePOST);
export const DELETE = privateRoute(handleDELETE);
