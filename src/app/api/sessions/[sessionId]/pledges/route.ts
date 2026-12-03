import { NextResponse } from 'next/server';
import { requireSessionAndAdmin } from '@/lib/api-helpers';
import { createPledge, getSession, listPledges } from '@/lib/db';
import { publishSessionEvent } from '@/lib/events';
import { createPledgeSchema } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ sessionId: string }> };

export async function GET(request: Request, context: RouteContext) {
  const { sessionId } = await context.params;
  const url = new URL(request.url);
  const includeHidden = url.searchParams.get('includeHidden') === '1';

  if (includeHidden) {
    const auth = await requireSessionAndAdmin(sessionId, request, { allowQuery: true });
    if (auth.error) return auth.error;
    return NextResponse.json({ pledges: await listPledges(sessionId, { includeHidden: true }) });
  }

  const session = await getSession(sessionId);
  if (!session) {
    return NextResponse.json({ error: 'Session not found' }, { status: 404 });
  }

  return NextResponse.json({ pledges: await listPledges(sessionId, { includeHidden: false }) });
}

export async function POST(request: Request, context: RouteContext) {
  const { sessionId } = await context.params;
  const session = await getSession(sessionId);
  if (!session) {
    return NextResponse.json({ error: 'Session not found' }, { status: 404 });
  }

  if (session.archived_at) {
    return NextResponse.json({ error: 'This session is archived and no longer accepting pledges.' }, { status: 409 });
  }

  try {
    const body = await request.json();
    const parsed = createPledgeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || 'Invalid pledge submission',
          issues: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const fc = session.fields_config;

    if (fc.organization.enabled && fc.organization.required && !data.organization?.trim()) {
      return NextResponse.json(
        { error: `${fc.organization.label} is required` },
        { status: 400 }
      );
    }
    if (fc.email.enabled && fc.email.required && !data.email?.trim()) {
      return NextResponse.json(
        { error: `${fc.email.label} is required` },
        { status: 400 }
      );
    }
    if (fc.phone.enabled && fc.phone.required && !data.phone?.trim()) {
      return NextResponse.json(
        { error: `${fc.phone.label} is required` },
        { status: 400 }
      );
    }
    if (fc.message.enabled && fc.message.required && !data.message?.trim()) {
      return NextResponse.json(
        { error: `${fc.message.label} is required` },
        { status: 400 }
      );
    }

    const pledge = await createPledge(sessionId, {
      name: data.name,
      organization: fc.organization.enabled ? data.organization : null,
      email: fc.email.enabled ? data.email : null,
      phone: fc.phone.enabled ? data.phone : null,
      message: fc.message.enabled ? data.message : null,
      paths: data.paths,
    });

    if (!pledge) {
      return NextResponse.json({ error: 'This session is no longer accepting pledges.' }, { status: 409 });
    }

    publishSessionEvent(sessionId, { type: 'pledge:created', pledge });
    return NextResponse.json({ pledge }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to save pledge' },
      { status: 400 }
    );
  }
}
