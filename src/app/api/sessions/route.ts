import { readRouteJson, privateRoute } from '@/lib/route-guard';
import { NextResponse } from 'next/server';
import { requireDashboardSession } from '@/lib/dashboard-auth';
import { sessionCore } from '@/lib/session-core';
import { createSessionSchema } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

async function handlePOST(request: Request) {
  const authError = await requireDashboardSession(request);
  if (authError) return authError;

  const mediaType = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (mediaType !== 'application/json') {
    return NextResponse.json({ error: 'Session creation requires application/json' }, { status: 415 });
  }

  try {
    const body = await readRouteJson(request, 'session');
    if (!body.ok) return Response.json({ error: body.error }, { status: body.status });
    const parsed = createSessionSchema.safeParse(body.data);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || 'Invalid session payload',
          issues: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const { session, adminToken } = await sessionCore.createSession(parsed.data);
    return NextResponse.json({ session, adminToken }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to create session' },
      { status: 400 }
    );
  }
}

export const POST = privateRoute(handlePOST);
