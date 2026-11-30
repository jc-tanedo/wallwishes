import { NextResponse } from 'next/server';
import { requireSessionAndAdmin } from '@/lib/api-helpers';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ sessionId: string }> };

export async function POST(request: Request, context: RouteContext) {
  const { sessionId } = await context.params;
  let bodyToken: string | null = null;
  try {
    const body = (await request.json()) as { token?: string };
    bodyToken = typeof body?.token === 'string' ? body.token : null;
  } catch {
    bodyToken = null;
  }

  const auth = await requireSessionAndAdmin(sessionId, request, { bodyToken });
  if (auth.error) return auth.error;

  return NextResponse.json({ valid: true, session: auth.session });
}
