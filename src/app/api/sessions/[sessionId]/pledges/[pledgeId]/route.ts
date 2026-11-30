import { NextResponse } from 'next/server';
import { requireSessionAndAdmin } from '@/lib/api-helpers';
import { deletePledge, updatePledge } from '@/lib/db';
import { publishSessionEvent } from '@/lib/events';
import { updatePledgeSchema } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ sessionId: string; pledgeId: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const { sessionId, pledgeId } = await context.params;
  const auth = await requireSessionAndAdmin(sessionId, request);
  if (auth.error) return auth.error;

  try {
    const body = await request.json();
    const parsed = updatePledgeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid pledge update' },
        { status: 400 }
      );
    }

    const updated = await updatePledge(sessionId, pledgeId, parsed.data);
    if (!updated) {
      return NextResponse.json({ error: 'Pledge not found' }, { status: 404 });
    }

    publishSessionEvent(sessionId, { type: 'pledge:updated', pledge: updated });
    return NextResponse.json({ pledge: updated });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Invalid JSON payload' },
      { status: 400 }
    );
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const { sessionId, pledgeId } = await context.params;
  const auth = await requireSessionAndAdmin(sessionId, request);
  if (auth.error) return auth.error;

  const deleted = await deletePledge(sessionId, pledgeId);
  if (!deleted) {
    return NextResponse.json({ error: 'Pledge not found' }, { status: 404 });
  }

  publishSessionEvent(sessionId, { type: 'pledge:deleted', pledgeId });
  return NextResponse.json({ deleted: true });
}
