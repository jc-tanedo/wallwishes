import { NextResponse } from 'next/server';
import { sessionCore } from '@/lib/session-core';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  try {
    const ok = await sessionCore.ping();
    return NextResponse.json({ ok, database: 'postgres' }, { status: ok ? 200 : 500 });
  } catch (error) {
    console.error('PostgreSQL health check failed', error);
    return NextResponse.json(
      { ok: false, database: 'postgres' },
      { status: 500 }
    );
  }
}
