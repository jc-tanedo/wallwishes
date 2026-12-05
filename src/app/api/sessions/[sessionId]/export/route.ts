import { requireSessionAndAdmin, privateRoute } from '@/lib/route-guard';
import { buildSessionExport } from '@/lib/exports';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ sessionId: string }> };

export const GET = privateRoute(async (request: Request, context: RouteContext) => {
  const { sessionId } = await context.params;
  const auth = await requireSessionAndAdmin(sessionId, request, { allowQuery: true });
  if (auth.error) return auth.error;

  const url = new URL(request.url);
  const format = url.searchParams.get('format') || 'csv';
  const theme = url.searchParams.get('theme') === 'dark' ? 'dark' : 'light';
  const pledges = await auth.organizer.listPledges();
  if (!pledges) return Response.json({ error: 'Organizer access required' }, { status: 401 });
  const result = await buildSessionExport(auth.session, pledges, format, theme);
  if (!result) return Response.json({ error: `Unsupported export format: ${format}` }, { status: 400 });

  return new Response(new Uint8Array(result.data), {
    headers: {
      'Content-Type': result.contentType,
      'Content-Disposition': `attachment; filename="${result.filename}"`,
    },
  });
});
