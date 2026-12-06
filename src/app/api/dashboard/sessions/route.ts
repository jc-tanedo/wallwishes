import { readRouteJson, privateRoute } from '@/lib/route-guard';
import { z } from 'zod';
import { requireSuperAdmin } from '@/lib/dashboard-auth';
import { sessionCore } from '@/lib/session-core';
import { archiveSessionSchema, sessionBackupSchema } from '@/lib/types';

const headers = { 'Cache-Control': 'no-store' };
const archiveSchema = archiveSessionSchema.extend({ sessionId: z.string().min(1).max(64) });

async function handleGET(request: Request) {
  const authError = await requireSuperAdmin(request);
  if (authError) return authError;

  return Response.json({ sessions: await sessionCore.superAdmin.listSessions() }, { headers });
}

async function handlePATCH(request: Request) {
  const authError = await requireSuperAdmin(request);
  if (authError) return authError;

  const body = await readRouteJson(request, 'auth');
  if (!body.ok) return Response.json({ error: body.error }, { status: body.status, headers });
  const parsed = archiveSchema.safeParse(body.data);
  if (!parsed.success) {
    return Response.json({ error: 'Invalid archive request' }, { status: 400, headers });
  }

  const session = await sessionCore.admin(parsed.data.sessionId, { superAdmin: true }).updateSession({ archived: parsed.data.archived });
  if (!session) {
    return Response.json({ error: 'Session not found' }, { status: 404, headers });
  }

  return Response.json({ archived_at: session.archived_at }, { headers });
}

async function handlePOST(request: Request) {
  const authError = await requireSuperAdmin(request);
  if (authError) return authError;

  const mediaType = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (mediaType !== 'application/json') {
    return Response.json({ error: 'Choose a WallWishes JSON backup file' }, { status: 415, headers });
  }
  const body = await readRouteJson(request, 'backup');
  if (!body.ok) return Response.json({ error: body.error }, { status: body.status, headers });
  const parsed = sessionBackupSchema.safeParse(body.data);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const message =
      issue?.code === 'too_big' && issue.path[0] === 'pledges'
        ? issue.message
        : 'This file is not a valid WallWishes session backup';
    return Response.json({ error: message }, { status: 400, headers });
  }

  try {
    const created = await sessionCore.superAdmin.importBackup(parsed.data);
    return Response.json(created, { status: 201, headers });
  } catch (error) {
    console.error('WallWishes backup import failed', error instanceof Error ? error.name : 'Unknown error');
    return Response.json({ error: 'Could not load the backup. Check that the file is complete and try again.' }, { status: 400, headers });
  }
}

export const GET = privateRoute(handleGET);
export const PATCH = privateRoute(handlePATCH);
export const POST = privateRoute(handlePOST);
