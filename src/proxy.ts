import { NextResponse } from 'next/server';
import { requireDashboardPassword } from '@/lib/dashboard-auth';

export function proxy(request: Request) {
  return requireDashboardPassword(request) ?? NextResponse.next({
    headers: { 'Cache-Control': 'private, no-store' },
  });
}

export const config = {
  matcher: '/',
};
