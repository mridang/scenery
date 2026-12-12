import { TrackerList } from '@/domain/adapters/torrents';
import { Magnets } from '@/domain/modules/torrents';
import { ApiError } from '@/lib/api';
import { genericTransport, withRetry } from '@/domain/transport';
import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

/**
 * Magnet resolver. The home page links each download here rather than
 * embedding a full magnet URI: on click we fetch the current best
 * tracker list and 302-redirect to a freshly-built `magnet:` link, which
 * the browser hands to the OS torrent handler.
 *
 * `Response.redirect` rejects non-HTTP targets, so the redirect is built
 * by hand with a `Location: magnet:` header.
 */
export async function GET(
  request: NextRequest,
  ctx: { params: Promise<{ hash: string }> },
): Promise<Response> {
  const { hash } = await ctx.params;
  if (!new Magnets().isValidInfoHash(hash)) {
    return ApiError.badRequest(
      'The info hash must be 40 hex characters.',
    ).toResponse();
  }
  const name = request.nextUrl.searchParams.get('dn');
  const trackers = await new TrackerList().bestTrackers(
    withRetry(genericTransport()),
  );
  return new Response(null, {
    status: 302,
    headers: {
      Location: new Magnets().buildMagnet(hash, name, trackers),
      'Cache-Control': 'no-store',
    },
  });
}
