import { NextResponse, type NextRequest } from 'next/server';
import {
  DASHBOARD_COOKIE,
  DASHBOARD_SESSION_SECONDS,
  isDashboardConfigured,
  startDashboardSession,
} from '@/lib/dashboard-auth';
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

export async function POST(request: NextRequest) {
  if (!isDashboardConfigured()) {
    return NextResponse.json({ error: 'Dashboard access has not been configured.' }, { status: 503, headers });
  }

  const mediaType = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (mediaType !== 'application/json') {
    return NextResponse.json({ error: 'Submit the dashboard sign-in form.' }, { status: 415, headers });
  }

  const body: unknown = await request.json().catch(() => null);
  const password = body && typeof body === 'object' && 'password' in body ? body.password : null;
  const token = typeof password === 'string' && password.length <= 1024
    ? startDashboardSession(password)
    : null;
  if (!token) {
    return NextResponse.json({ error: 'That password didn’t match. Please try again.' }, { status: 401, headers });
  }

  const response = NextResponse.json({ ok: true }, { headers });
  response.cookies.set(DASHBOARD_COOKIE, token, { ...cookieOptions(request), maxAge: DASHBOARD_SESSION_SECONDS });
  return response;
}

export function DELETE(request: NextRequest) {
  const response = NextResponse.json({ ok: true }, { headers });
  response.cookies.set(DASHBOARD_COOKIE, '', { ...cookieOptions(request), maxAge: 0 });
  return response;
}
