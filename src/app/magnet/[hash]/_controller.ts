/**
 * @packageDocumentation
 *
 * The `/magnet/<hash>` controller: it takes the transport that fetches the
 * tracker list from its caller, so the route supplies the network path and a
 * test supplies a stub.
 */

import { TrackerList } from '@/domain/adapters/torrents';
import { Magnets } from '@/domain/modules/torrents';
import { ApiError } from '@/lib/api';
import type { NextRequest } from 'next/server';

/** What the controller needs from its caller. */
export interface MagnetControllerDeps {
  /** The fetch that reads the live tracker list. */
  readonly transport: typeof fetch;
}

/** The route parameters of `/magnet/[hash]`. */
export interface MagnetParams {
  readonly params: Promise<{ hash: string }>;
}

/** Resolves an info hash to a redirect to a freshly built `magnet:` link. */
export class MagnetController {
  /**
   * @param deps - The transport used to read the live tracker list.
   */
  public constructor(private readonly deps: MagnetControllerDeps) {}

  /**
   * Answers 400 for a malformed info hash, and otherwise 302 to a `magnet:` link
   * carrying the live trackers and the optional `dn` name.
   */
  public async handle(
    request: NextRequest,
    ctx: MagnetParams,
  ): Promise<Response> {
    const { hash } = await ctx.params;
    if (!new Magnets().isValidInfoHash(hash)) {
      return ApiError.badRequest(
        'The info hash must be 40 hex characters.',
      ).toResponse();
    }
    const name = request.nextUrl.searchParams.get('dn');
    const trackers = await new TrackerList().bestTrackers(this.deps.transport);
    return new Response(null, {
      status: 302,
      headers: {
        Location: new Magnets().buildMagnet(hash, name, trackers),
        'Cache-Control': 'no-store',
      },
    });
  }
}
