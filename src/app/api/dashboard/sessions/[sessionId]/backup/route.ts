import { requireSuperAdmin } from '@/lib/dashboard-auth';
import { exportSessionBackup } from '@/lib/db';

export async function GET(request: Request, context: { params: Promise<{ sessionId: string }> }) {
  const authError = requireSuperAdmin(request);
  if (authError) return authError;

  const { sessionId } = await context.params;
  const backup = await exportSessionBackup(sessionId);
  if (!backup) return Response.json({ error: 'Session not found' }, { status: 404 });

  return Response.json(backup, {
    headers: {
      'Cache-Control': 'no-store',
      'Content-Disposition': `attachment; filename="wallwishes-${sessionId.replace(/[^\w-]/g, '_')}-backup.json"`,
    },
  });
}
