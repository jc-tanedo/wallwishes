import { NextResponse } from 'next/server';
import { requireSessionAndAdmin } from '@/lib/api-helpers';
import { listPledges } from '@/lib/db';
import {
  generateCsv,
  generateExcel,
  generateWallPosterPdf,
  generateWallPosterPng,
  generateWallPosterSvg,
  generateZipBundle,
} from '@/lib/exports';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ sessionId: string }> };

function sanitizeFilename(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return slug || 'wallwishes';
}

export async function GET(request: Request, context: RouteContext) {
  const { sessionId } = await context.params;
  const auth = await requireSessionAndAdmin(sessionId, request, { allowQuery: true });
  if (auth.error) return auth.error;

  const session = auth.session!;
  const url = new URL(request.url);
  const format = url.searchParams.get('format') || 'csv';
  const theme = url.searchParams.get('theme') === 'dark' ? 'dark' : 'light';

  const allPledges = await listPledges(sessionId, { includeHidden: true });
  const visiblePledges = allPledges.filter((p) => !p.is_hidden);
  const fileBase = `${sanitizeFilename(session.title)}-${session.id}`;

  switch (format) {
    case 'csv': {
      const buf = generateCsv(allPledges);
      return new NextResponse(new Uint8Array(buf), {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="${fileBase}-pledges.csv"`,
        },
      });
    }
    case 'xlsx': {
      const buf = await generateExcel(session, allPledges, { embedSignatures: false });
      return new NextResponse(new Uint8Array(buf), {
        headers: {
          'Content-Type':
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition': `attachment; filename="${fileBase}-pledges.xlsx"`,
        },
      });
    }
    case 'xlsx-images': {
      const buf = await generateExcel(session, allPledges, { embedSignatures: true });
      return new NextResponse(new Uint8Array(buf), {
        headers: {
          'Content-Type':
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition': `attachment; filename="${fileBase}-pledges-with-signatures.xlsx"`,
        },
      });
    }
    case 'zip': {
      const buf = await generateZipBundle(session, allPledges);
      return new NextResponse(new Uint8Array(buf), {
        headers: {
          'Content-Type': 'application/zip',
          'Content-Disposition': `attachment; filename="${fileBase}-bundle.zip"`,
        },
      });
    }
    case 'poster-svg': {
      const svg = generateWallPosterSvg(session, visiblePledges, theme);
      return new NextResponse(svg, {
        headers: {
          'Content-Type': 'image/svg+xml; charset=utf-8',
          'Content-Disposition': `attachment; filename="${fileBase}-wall-${theme}.svg"`,
        },
      });
    }
    case 'poster-png': {
      const buf = generateWallPosterPng(session, visiblePledges, theme);
      return new NextResponse(new Uint8Array(buf), {
        headers: {
          'Content-Type': 'image/png',
          'Content-Disposition': `attachment; filename="${fileBase}-wall-${theme}.png"`,
        },
      });
    }
    case 'poster-pdf': {
      const buf = await generateWallPosterPdf(session, visiblePledges, theme);
      return new NextResponse(new Uint8Array(buf), {
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename="${fileBase}-wall-${theme}.pdf"`,
        },
      });
    }
    default:
      return NextResponse.json(
        { error: `Unsupported export format: ${format}` },
        { status: 400 }
      );
  }
}
