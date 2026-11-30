import { NextResponse } from 'next/server';
import { requireSessionAndAdmin } from '@/lib/api-helpers';
import { getPledge } from '@/lib/db';
import { publishSessionEvent } from '@/lib/events';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ sessionId: string; pledgeId: string }> };

export async function POST(request: Request, context: RouteContext) {
  const { sessionId, pledgeId } = await context.params;
  const auth = await requireSessionAndAdmin(sessionId, request);
  if (auth.error) return auth.error;

  const pledge = await getPledge(sessionId, pledgeId);
  if (!pledge) {
    return NextResponse.json({ error: 'Pledge not found' }, { status: 404 });
  }

  publishSessionEvent(sessionId, { type: 'pledge:spotlight', pledge });
  return NextResponse.json({ ok: true });
}
