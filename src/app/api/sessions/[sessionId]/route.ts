import { NextResponse } from 'next/server';
import { requireSessionAndAdmin, readRouteJson, privateRoute } from '@/lib/route-guard';
import { sessionCore } from '@/lib/session-core';
import { CONFIRM_SESSION_HEADER, confirmsSessionDeletion } from '@/lib/organizer-client';
import { sessionPatchSchema } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ sessionId: string }> };

export async function GET(request: Request, context: RouteContext) {
  const { sessionId } = await context.params;
  if (request.headers.has('x-admin-token') || new URL(request.url).searchParams.get('scope') === 'admin') {
    const auth = await requireSessionAndAdmin(sessionId, request);
    if (auth.error) return auth.error;
    return NextResponse.json({
      session: auth.session,
      counts: await sessionCore.public.getSessionCounts(sessionId),
    }, { headers: { 'Cache-Control': 'no-store' } });
  }
  const session = await sessionCore.public.getSession(sessionId);
  if (!session) {
    return NextResponse.json({ error: 'Session not found' }, { status: 404 });
  }
  const counts = await sessionCore.public.getSessionCounts(sessionId);
  return NextResponse.json({ session, counts });
}

async function handlePATCH(request: Request, context: RouteContext) {
  const { sessionId } = await context.params;
  const auth = await requireSessionAndAdmin(sessionId, request);
  if (auth.error) return auth.error;

  try {
    const body = await readRouteJson(request, 'session');
    if (!body.ok) return Response.json({ error: body.error }, { status: body.status });
    const parsed = sessionPatchSchema.safeParse(body.data);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || 'Invalid session update',
          issues: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const updated = await auth.organizer.updateSession(parsed.data);
    if (!updated) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 });
    }

    return NextResponse.json({ session: updated });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Invalid JSON payload' },
      { status: 400 }
    );
  }
}

async function handleDELETE(request: Request, context: RouteContext) {
  const { sessionId } = await context.params;
  const auth = await requireSessionAndAdmin(sessionId, request);
  if (auth.error) return auth.error;

  if (!confirmsSessionDeletion(sessionId, request.headers.get(CONFIRM_SESSION_HEADER))) {
    return NextResponse.json(
      { error: 'Confirm the displayed Session ID to delete this event. Refresh the page or update the app if needed.' },
      { status: 400 }
    );
  }
  const deleted = await auth.organizer.deleteSession();
  if (!deleted) {
    return NextResponse.json({ error: 'Session not found' }, { status: 404 });
  }
  return NextResponse.json({ deleted: true });
}

export const PATCH = privateRoute(handlePATCH);
export const DELETE = privateRoute(handleDELETE);
