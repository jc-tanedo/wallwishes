import { NextResponse } from 'next/server';
import { requireSessionAndAdmin, readRouteJson, privateRoute } from '@/lib/route-guard';
import { updatePledgeSchema } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ sessionId: string; pledgeId: string }> };

async function handleGET(request: Request, context: RouteContext) {
  const { sessionId, pledgeId } = await context.params;
  const auth = await requireSessionAndAdmin(sessionId, request);
  if (auth.error) return auth.error;

  const pledge = await auth.organizer.getPledge(pledgeId);
  if (!pledge) {
    return NextResponse.json({ error: 'Pledge not found' }, { status: 404 });
  }

  return NextResponse.json({ pledge });
}

async function handlePATCH(request: Request, context: RouteContext) {
  const { sessionId, pledgeId } = await context.params;
  const auth = await requireSessionAndAdmin(sessionId, request, { moderate: true });
  if (auth.error) return auth.error;

  try {
    const body = await readRouteJson(request, 'pledge');
    if (!body.ok) return Response.json({ error: body.error }, { status: body.status });
    const parsed = updatePledgeSchema.safeParse(body.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid pledge update' },
        { status: 400 }
      );
    }

    const updated = await auth.organizer.updatePledge(pledgeId, parsed.data);
    if (!updated) {
      return NextResponse.json({ error: 'Pledge not found' }, { status: 404 });
    }

    return NextResponse.json({ pledge: updated });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Invalid JSON payload' },
      { status: 400 }
    );
  }
}

async function handleDELETE(request: Request, context: RouteContext) {
  const { sessionId, pledgeId } = await context.params;
  const auth = await requireSessionAndAdmin(sessionId, request);
  if (auth.error) return auth.error;

  const deleted = await auth.organizer.deletePledge(pledgeId);
  if (!deleted) {
    return NextResponse.json({ error: 'Pledge not found' }, { status: 404 });
  }

  return NextResponse.json({ deleted: true });
}

export const GET = privateRoute(handleGET);
export const PATCH = privateRoute(handlePATCH);
export const DELETE = privateRoute(handleDELETE);
