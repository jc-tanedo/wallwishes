import { requireSuperAdmin } from '@/lib/dashboard-auth';
import { sessionCore } from '@/lib/session-core';

const headers = { 'Cache-Control': 'no-store' };

export async function POST(
  request: Request,
  context: { params: Promise<{ sessionId: string }> }
) {
  const authError = await requireSuperAdmin(request);
  if (authError) return authError;

  const { sessionId } = await context.params;
  const rotated = await sessionCore.superAdmin.rotateOrganizerKey(sessionId);
  if (!rotated) {
    return Response.json({ error: 'Session not found' }, { status: 404, headers });
  }

  return Response.json(rotated, { headers });
}
