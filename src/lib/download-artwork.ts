import { NextResponse } from 'next/server';
import { getOrganizer } from '@/lib/route-guard';
import { sessionCore } from '@/lib/session-core';
import { renderSvgToPng } from '@/lib/exports';
import { buildStandaloneSignatureSvg } from '@/lib/signature';
import { buildPledgeDownloadFilename, buildReviewSvg } from '@/lib/review-svg';

type RouteContext = { params: Promise<{ sessionId: string; pledgeId: string }> };

export async function downloadArtwork(request: Request, context: RouteContext, kind: 'signature' | 'review') {
  const { sessionId, pledgeId } = await context.params;
  const pledge = await sessionCore.public.getVisiblePledge(sessionId, pledgeId) ??
    await (await getOrganizer(sessionId, request, { allowQuery: true })).getPledge(pledgeId);
  if (!pledge || (kind === 'review') !== Boolean(pledge.review_text)) {
    return NextResponse.json({ error: 'Pledge not found' }, { status: 404 });
  }

  const session = await sessionCore.public.getSession(sessionId);
  const url = new URL(request.url);
  const format = url.searchParams.get('format') === 'png' ? 'png' : 'svg';
  const filename = buildPledgeDownloadFilename({
    name: pledge.name,
    id: pledge.id,
    showName: session?.show_pledge_names ?? false,
    kind,
    format,
  });

  const standaloneSvg = kind === 'review'
    ? buildReviewSvg(pledge.review_text ?? '', pledge.rating, { width: 960, height: 480 })
    : buildStandaloneSignatureSvg(pledge.signature_strokes, {
        background: '#FFFFFF',
        inkColor: '#111827',
      });

  if (format === 'png') {
    const png = renderSvgToPng(standaloneSvg, 960);
    return new NextResponse(new Uint8Array(png), {
      headers: {
        'Content-Type': 'image/png',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  }

  return new NextResponse(standaloneSvg, {
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  });
}
