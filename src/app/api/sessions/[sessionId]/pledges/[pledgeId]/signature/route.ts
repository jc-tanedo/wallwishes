import { NextResponse } from 'next/server';
import { extractAdminToken } from '@/lib/api-helpers';
import { getPledge, verifyAdminToken } from '@/lib/db';
import { renderSvgToPng } from '@/lib/exports';
import { buildStandaloneSignatureSvg } from '@/lib/signature';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ sessionId: string; pledgeId: string }> };

export async function GET(request: Request, context: RouteContext) {
  const { sessionId, pledgeId } = await context.params;
  const pledge = await getPledge(sessionId, pledgeId);
  if (!pledge) {
    return NextResponse.json({ error: 'Pledge not found' }, { status: 404 });
  }

  if (pledge.is_hidden) {
    const token = extractAdminToken(request, { allowQuery: true });
    if (!(await verifyAdminToken(sessionId, token))) {
      return NextResponse.json({ error: 'Pledge is hidden' }, { status: 403 });
    }
  }

  const url = new URL(request.url);
  const format = url.searchParams.get('format') === 'png' ? 'png' : 'svg';
  const safeName =
    pledge.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'signature';

  const standaloneSvg = buildStandaloneSignatureSvg(pledge.signature_strokes, {
    background: '#FFFFFF',
    inkColor: '#111827',
  });

  if (format === 'png') {
    const png = renderSvgToPng(standaloneSvg, 960);
    return new NextResponse(new Uint8Array(png), {
      headers: {
        'Content-Type': 'image/png',
        'Content-Disposition': `attachment; filename="${safeName}-${pledge.id.slice(0, 6)}.png"`,
      },
    });
  }

  return new NextResponse(standaloneSvg, {
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Content-Disposition': `attachment; filename="${safeName}-${pledge.id.slice(0, 6)}.svg"`,
    },
  });
}
