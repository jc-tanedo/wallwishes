import { readRouteJson } from '@/lib/route-guard';
import { createRateLimiter, getClientIp } from '@/lib/rate-limit';
import { sessionCore } from '@/lib/session-core';

const limiter = createRateLimiter();
const headers = { 'Cache-Control': 'no-store' };

export const runtime = 'nodejs';

export async function POST(request: Request, context: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await context.params;
  const rate = limiter.consume(getClientIp(request), 5, 5 * 60_000);
  if (!rate.allowed) {
    return Response.json({ error: 'Too many unlock attempts. Try again later.' }, {
      status: 429, headers: { ...headers, 'Retry-After': String(rate.retryAfterSeconds) },
    });
  }

  const body = await readRouteJson(request, 'auth');
  if (!body.ok) return Response.json({ error: body.error }, { status: body.status, headers });
  const pin = (body.data as { pin?: unknown } | null)?.pin;
  if (typeof pin !== 'string' || !/^\d{4,8}$/.test(pin)) {
    return Response.json({ error: 'Enter a 4 to 8 digit PIN.' }, { status: 400, headers });
  }

  const valid = await sessionCore.public.verifyKioskPin(sessionId, pin);
  if (valid === null) return Response.json({ error: 'Session not found' }, { status: 404, headers });
  if (!valid) return Response.json({ error: 'Incorrect PIN. Please try again.' }, { status: 403, headers });
  return Response.json({ valid: true }, { headers });
}
