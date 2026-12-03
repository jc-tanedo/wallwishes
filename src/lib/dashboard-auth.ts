import { createHash, timingSafeEqual } from 'node:crypto';

const hash = (value: string | Buffer) => createHash('sha256').update(value).digest();

export function getDashboardRole(request: Request): 'organizer' | 'super-admin' | null {
  const credentials = request.headers.get('authorization')?.match(/^Basic ([A-Za-z0-9+/]+={0,2})$/i);
  if (!credentials) return null;

  const supplied = hash(Buffer.from(credentials[1], 'base64'));
  const password = process.env.WALLWISHES_DASHBOARD_PASSWORD;
  const superPassword = process.env.WALLWISHES_SUPER_ADMIN_PASSWORD;
  if (password?.trim() && timingSafeEqual(supplied, hash(`wallwishes:${password}`))) {
    return 'organizer';
  }
  if (superPassword?.trim() && timingSafeEqual(supplied, hash(`wallwishes:${superPassword}`))) {
    return 'super-admin';
  }
  return null;
}

export function requireDashboardPassword(request: Request): Response | null {
  if (getDashboardRole(request)) return null;

  if (!process.env.WALLWISHES_DASHBOARD_PASSWORD?.trim() && !process.env.WALLWISHES_SUPER_ADMIN_PASSWORD?.trim()) {
    return Response.json({ error: 'Set WALLWISHES_DASHBOARD_PASSWORD to enable the dashboard' }, {
      status: 503,
      headers: { 'Cache-Control': 'no-store' },
    });
  }

  return Response.json({ error: 'Dashboard password required' }, {
    status: 401,
    headers: {
      'WWW-Authenticate': 'Basic realm="WallWishes Dashboard", charset="UTF-8"',
      'Cache-Control': 'no-store',
    },
  });
}

export function requireSuperAdmin(request: Request): Response | null {
  if (getDashboardRole(request) === 'super-admin') return null;
  return Response.json({ error: 'Super-admin access required' }, {
    status: 403,
    headers: { 'Cache-Control': 'no-store' },
  });
}
