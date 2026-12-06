import { cookies } from 'next/headers';
import { getDashboardRole } from '@/lib/dashboard-auth';
import { extractAdminToken } from '@/lib/route-guard';
import { sessionCore } from '@/lib/session-core';
import type { SSEEventPayload } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ sessionId: string }> };

export async function GET(request: Request, context: RouteContext) {
  const { sessionId } = await context.params;
  const admin = new URL(request.url).searchParams.get('scope') === 'admin';
  const headers = { 'Cache-Control': admin ? 'no-store, no-transform' : 'no-cache, no-transform' };
  const pending: SSEEventPayload[] = [];
  let receive = (event: SSEEventPayload) => { pending.push(event); };

  let unsubscribe: () => void;
  if (admin) {
    let cookie: string | undefined;
    try {
      cookie = (await cookies()).get(`wallwishes_sa_${sessionId}`)?.value;
    } catch {
      // Outside Next.js request context (e.g., direct route unit tests).
    }
    const subscription = await sessionCore.subscribeAdmin(sessionId, {
      cookie,
      token: extractAdminToken(request),
      superAdmin: (await getDashboardRole(request)) === 'super-admin',
    }, (event) => receive(event));
    if (typeof subscription !== 'function') {
      return Response.json({ error: subscription === 'missing' ? 'Session not found' : 'Organizer access required' }, {
        status: subscription === 'missing' ? 404 : 401, headers,
      });
    }
    unsubscribe = subscription;
  } else {
    if (!await sessionCore.public.getSession(sessionId)) {
      return Response.json({ error: 'Session not found' }, { status: 404, headers });
    }
    unsubscribe = sessionCore.public.subscribe(sessionId, (event) => receive(event));
  }

  const encoder = new TextEncoder();
  let cleanup: () => void;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      const send = (data: string) => {
        if (!closed) controller.enqueue(encoder.encode(data));
      };
      const heartbeat = setInterval(() => send(`: ping ${Date.now()}\n\n`), 15_000);
      cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        unsubscribe();
        request.signal.removeEventListener('abort', cleanup);
        try {
          controller.close();
        } catch {
          // The consumer closed the stream.
        }
      };
      receive = (event) => {
        send(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
        if (event.type === 'session:deleted' || event.type === 'stream:revoked') cleanup();
      };
      request.signal.addEventListener('abort', cleanup, { once: true });
      if (request.signal.aborted) {
        cleanup();
        return;
      }
      receive({ type: 'connected', sessionId, timestamp: new Date().toISOString() });
      pending.forEach(receive);
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      ...headers,
      'Content-Type': 'text/event-stream; charset=utf-8',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
