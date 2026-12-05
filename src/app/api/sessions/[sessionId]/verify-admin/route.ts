import { NextResponse } from 'next/server';
import { requireSessionAndAdmin, readRouteJson, privateRoute } from '@/lib/route-guard';
import { withBasePath } from '@/lib/url';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ sessionId: string }> };

async function handlePOST(request: Request, context: RouteContext) {
  const { sessionId } = await context.params;
  const body = request.body ? await readRouteJson(request, 'auth') : null;
  if (body && !body.ok && body.status === 413) {
    return NextResponse.json({ error: body.error }, { status: body.status });
  }
  const token = (body?.ok ? body.data as { token?: unknown } | null : null)?.token;
  const bodyToken = typeof token === 'string' ? token : null;

  const auth = await requireSessionAndAdmin(sessionId, request, { bodyToken });
  if (auth.error) return auth.error;

  const response = NextResponse.json({
    valid: true,
    session: auth.session,
    authMethod: auth.authMethod,
  });
  if (auth.streamCookie) {
    response.cookies.set(`wallwishes_sa_${sessionId}`, auth.streamCookie, {
      httpOnly: true,
      sameSite: 'lax',
      secure: new URL(request.url).protocol === 'https:' ||
        request.headers.get('x-forwarded-proto')?.split(',')[0].trim() === 'https',
      path: withBasePath(`/api/sessions/${sessionId}/events`),
      maxAge: 12 * 60 * 60,
    });
  }
  return response;
}

export const POST = privateRoute(handlePOST);
