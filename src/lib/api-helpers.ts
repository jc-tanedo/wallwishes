import { NextResponse } from 'next/server';
import { getSession, verifyAdminToken } from './db';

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

export async function requireSessionAndAdmin(
  sessionId: string,
  request: Request,
  options?: { allowQuery?: boolean; bodyToken?: string | null }
) {
  const session = await getSession(sessionId);
  if (!session) {
    return {
      error: NextResponse.json({ error: 'Session not found' }, { status: 404 }),
      session: null,
    };
  }

  const token = extractAdminToken(request, options);
  if (!(await verifyAdminToken(sessionId, token))) {
    return {
      error: NextResponse.json({ error: 'Invalid or missing admin token' }, { status: 401 }),
      session: null,
    };
  }

  return { error: null, session };
}
