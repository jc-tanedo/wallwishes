import { z } from 'zod';
import { requireSuperAdmin } from '@/lib/dashboard-auth';
import { importSessionBackup, listManagedSessions, updateSession } from '@/lib/db';
import { publishSessionEvent } from '@/lib/events';
import { archiveSessionSchema, sessionBackupSchema } from '@/lib/types';

const headers = { 'Cache-Control': 'no-store' };
const archiveSchema = archiveSessionSchema.extend({ sessionId: z.string().min(1).max(64) });

export async function GET(request: Request) {
  const authError = requireSuperAdmin(request);
  if (authError) return authError;

  return Response.json({ sessions: await listManagedSessions() }, { headers });
}

export async function PATCH(request: Request) {
  const authError = requireSuperAdmin(request);
  if (authError) return authError;

  const parsed = archiveSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: 'Invalid archive request' }, { status: 400, headers });
  }

  const session = await updateSession(parsed.data.sessionId, { archived: parsed.data.archived });
  if (!session) {
    return Response.json({ error: 'Session not found' }, { status: 404, headers });
  }

  publishSessionEvent(session.id, { type: 'session:updated', session });
  return Response.json({ archived_at: session.archived_at }, { headers });
}

export async function POST(request: Request) {
  const authError = requireSuperAdmin(request);
  if (authError) return authError;

  const mediaType = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (mediaType !== 'application/json') {
    return Response.json({ error: 'Choose a WallWishes JSON backup file' }, { status: 415, headers });
  }
  const parsed = sessionBackupSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: 'This file is not a valid WallWishes session backup' }, { status: 400, headers });
  }

  try {
    const created = await importSessionBackup(parsed.data);
    return Response.json(created, { status: 201, headers });
  } catch (error) {
    console.error('WallWishes backup import failed', error instanceof Error ? error.name : 'Unknown error');
    return Response.json({ error: 'Could not load the backup. Check that the file is complete and try again.' }, { status: 400, headers });
  }
}
