import { NextResponse } from 'next/server';
import { requireDashboardPassword } from '@/lib/dashboard-auth';
import { createSession } from '@/lib/db';
import { createSessionSchema } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request: Request) {
  const authError = requireDashboardPassword(request);
  if (authError) return authError;

  const mediaType = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (mediaType !== 'application/json') {
    return NextResponse.json({ error: 'Session creation requires application/json' }, { status: 415 });
  }

  try {
    const body = await request.json();
    const parsed = createSessionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || 'Invalid session payload',
          issues: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const { session, adminToken } = await createSession(parsed.data);
    return NextResponse.json({ session, adminToken }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to create session' },
      { status: 400 }
    );
  }
}
