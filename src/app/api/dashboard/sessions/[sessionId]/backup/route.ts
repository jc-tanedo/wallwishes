import { requireSuperAdmin } from '@/lib/dashboard-auth';
import { privateRoute } from '@/lib/route-guard';
import { sessionCore } from '@/lib/session-core';

async function getBackup(request: Request, context: { params: Promise<{ sessionId: string }> }) {
  const authError = await requireSuperAdmin(request);
  if (authError) return authError;

  const { sessionId } = await context.params;
  const backup = await sessionCore.superAdmin.exportBackup(sessionId);
  if (!backup) return Response.json({ error: 'Session not found' }, { status: 404 });

  return Response.json(backup, {
    headers: {
      'Cache-Control': 'no-store',
      'Content-Disposition': `attachment; filename="wallwishes-${sessionId.replace(/[^\w-]/g, '_')}-backup.json"`,
    },
  });
}

export const GET = privateRoute(getBackup);
