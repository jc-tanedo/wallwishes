import { downloadArtwork } from '@/lib/download-artwork';
import { privateRoute } from '@/lib/route-guard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const GET = privateRoute((request: Request, context: Parameters<typeof downloadArtwork>[1]) =>
  downloadArtwork(request, context, 'signature')
);
