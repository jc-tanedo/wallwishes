import { NextResponse } from 'next/server';
import { requireSessionAndAdmin, readRouteJson, privateRoute, markPrivate } from '@/lib/route-guard';
import { sessionCore } from '@/lib/session-core';
import {
  consumePledgeRateLimit,
  getClientIp,
} from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ sessionId: string }> };

export async function GET(request: Request, context: RouteContext) {
  const { sessionId } = await context.params;
  const url = new URL(request.url);
  const includeHidden = url.searchParams.get('includeHidden') === '1';

  if (includeHidden) {
    const auth = await requireSessionAndAdmin(sessionId, request, { allowQuery: true });
    if (auth.error) return auth.error;
    return markPrivate(NextResponse.json({ pledges: await auth.organizer.listPledges() ?? [] }));
  }

  const session = await sessionCore.public.getSession(sessionId);
  if (!session) {
    return NextResponse.json({ error: 'Session not found' }, { status: 404 });
  }

  const pledges = await sessionCore.public.listPledges(sessionId);
  return NextResponse.json({ pledges });
}

async function handlePOST(request: Request, context: RouteContext) {
  const { sessionId } = await context.params;

  const rate = consumePledgeRateLimit(getClientIp(request));
  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Too many pledges submitted right now. Please wait a moment and try again.' },
      { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
    );
  }

  const bodyResult = await readRouteJson(request, 'pledge');
  if (!bodyResult.ok) {
    return NextResponse.json({ error: bodyResult.error }, { status: bodyResult.status });
  }

  try {
    const result = await sessionCore.public.submitPledge(sessionId, bodyResult.data);
    switch (result.status) {
      case 'created':
        return NextResponse.json({ pledge: result.pledge }, { status: 201 });
      case 'missing':
        return NextResponse.json({ error: 'Session not found' }, { status: 404 });
      case 'archived':
        return NextResponse.json({ error: 'This session is archived and no longer accepting pledges.' }, { status: 409 });
      case 'invalid':
        return NextResponse.json({ error: result.error, issues: result.issues }, { status: 400 });
    }
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to save pledge' },
      { status: 400 }
    );
  }
}

export const POST = privateRoute(handlePOST);
