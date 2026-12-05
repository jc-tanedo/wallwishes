import { NextResponse } from 'next/server';
import { sessionCore } from '@/lib/session-core';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ sessionId: string; pledgeId: string }> };

const headers = { 'Cache-Control': 'no-store' };

export async function GET(_request: Request, context: RouteContext) {
  const { sessionId, pledgeId } = await context.params;
  const result = await sessionCore.public.getKeepsake(sessionId, pledgeId);
  if (result.status !== 'available') {
    const message = {
      missing: 'Keepsake not found',
      disabled: 'Keepsake cards are disabled for this event.',
      hidden: 'This pledge keepsake is awaiting approval or hidden.',
    };
    return NextResponse.json({ error: message[result.status] }, {
      status: result.status === 'missing' ? 404 : 403, headers,
    });
  }

  return NextResponse.json(
    { session: result.session, pledge: result.pledge },
    { headers }
  );
}
