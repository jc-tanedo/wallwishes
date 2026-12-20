import { NextResponse } from 'next/server';
import { sessionCore } from '@/lib/session-core';
import pkg from '../../../../package.json' with { type: 'json' };

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const HEALTH_META = {
  database: 'postgres',
  version: pkg.version,
  mobileApiVersion: 1,
  capabilities: {
    bearerDashboardAuth: true,
    headerAdminSse: true,
    accessCardExport: true,
    reviewWalls: true,
    branding: true,
  },
} as const;

export async function GET() {
  try {
    const ok = await sessionCore.ping();
    return NextResponse.json(
      { ok, ...HEALTH_META },
      { status: ok ? 200 : 500, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error('PostgreSQL health check failed', error);
    return NextResponse.json(
      { ok: false, ...HEALTH_META },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
