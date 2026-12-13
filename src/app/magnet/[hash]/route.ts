import { genericTransport, withRetry } from '@/domain/transport';
import { MagnetController } from './_controller';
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
  return new MagnetController({
    transport: withRetry(genericTransport()),
  }).handle(request, ctx);
}
