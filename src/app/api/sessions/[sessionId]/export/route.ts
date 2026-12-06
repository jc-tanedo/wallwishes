import { extractAdminToken, requireSessionAndAdmin, privateRoute } from '@/lib/route-guard';
import { buildSessionExport, generateSessionAccessCardPng } from '@/lib/exports';
import { BASE_PATH, normalizeServerBaseUrl } from '@/lib/url';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ sessionId: string }> };

export const GET = privateRoute(async (request: Request, context: RouteContext) => {
  const { sessionId } = await context.params;
  const auth = await requireSessionAndAdmin(sessionId, request, { allowQuery: true });
  if (auth.error) return auth.error;

  const url = new URL(request.url);
  const format = url.searchParams.get('format') || 'csv';

  if (format === 'access-card') {
    const adminToken = extractAdminToken(request, { allowQuery: true });
    if (auth.authMethod !== 'token' || !adminToken) {
      return Response.json(
        { error: 'Organizer key required to generate an access card. Reset the admin key in Sessions to create a new one.' },
        { status: 400 }
      );
    }

    const rawBaseUrl = url.searchParams.get('baseUrl');
    let baseUrl: string;
    if (rawBaseUrl !== null) {
      const normalized = normalizeServerBaseUrl(rawBaseUrl);
      if (!normalized.ok) {
        return Response.json({ error: normalized.error }, { status: 400 });
      }
      baseUrl = normalized.baseUrl;
    } else {
      const proto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() || url.protocol.replace(/:$/, '') || 'https';
      const host = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim() || request.headers.get('host')?.trim() || url.host;
      baseUrl = `${proto}://${host}${BASE_PATH}`;
    }

    const png = await generateSessionAccessCardPng(auth.session, adminToken, baseUrl);
    return new Response(new Uint8Array(png), {
      headers: {
        'Content-Type': 'image/png',
        'Content-Disposition': `attachment; filename="wallwishes-${auth.session.id}-access-card.png"`,
      },
    });
  }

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
