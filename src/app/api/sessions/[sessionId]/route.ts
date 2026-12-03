import { NextResponse } from 'next/server';
import { requireSessionAndAdmin } from '@/lib/api-helpers';
import { deleteSession, getSession, getSessionCounts, updateSession } from '@/lib/db';
import { publishSessionEvent } from '@/lib/events';
import { archiveSessionSchema, updateSessionSchema } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const sessionPatchSchema = updateSessionSchema.merge(archiveSessionSchema.partial());

type RouteContext = { params: Promise<{ sessionId: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const { sessionId } = await context.params;
  const session = await getSession(sessionId);
  if (!session) {
    return NextResponse.json({ error: 'Session not found' }, { status: 404 });
  }
  const counts = await getSessionCounts(sessionId);
  return NextResponse.json({ session, counts });
}

export async function PATCH(request: Request, context: RouteContext) {
  const { sessionId } = await context.params;
  const auth = await requireSessionAndAdmin(sessionId, request);
  if (auth.error) return auth.error;

  try {
    const body = await request.json();
    const parsed = sessionPatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || 'Invalid session update',
          issues: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const updated = await updateSession(sessionId, parsed.data);
    if (!updated) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 });
    }

    publishSessionEvent(sessionId, { type: 'session:updated', session: updated });
    return NextResponse.json({ session: updated });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Invalid JSON payload' },
      { status: 400 }
    );
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const { sessionId } = await context.params;
  const auth = await requireSessionAndAdmin(sessionId, request);
  if (auth.error) return auth.error;

  const deleted = await deleteSession(sessionId);
  if (!deleted) {
    return NextResponse.json({ error: 'Session not found' }, { status: 404 });
  }
  return NextResponse.json({ deleted: true });
}
