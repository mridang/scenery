/**
 * @packageDocumentation
 *
 * The Pirate Bay's official JSON API (`q.php`) as a torrent provider. Lookups
 * by IMDb id are native (`q=tt…&cat=200`); an empty result is a single
 * sentinel row with an all-zero info hash. Built on {@link JsonClient}: fetch
 * and Zod-decode, then map to the module's {@link LookupResult}.
 */

import { JsonClient } from '@/domain/http/client';

import { TorrentNameParser } from './name-parser';
import { ApibayResponseSchema } from './responses';
import type { ApibayStream } from './responses';
import type { ApibayOptions } from './types';
import type {
  LookupResult,
  ParsedTorrent,
  TorrentProvider,
} from '@/domain/modules/torrents';

const EMPTY_HASH = '0000000000000000000000000000000000000000';
const ACCEPT_JSON: RequestInit = { headers: { Accept: 'application/json' } };

/**
 * Asks apibay for the torrents of a film. It exists to be the fallback
 * source when Torrentio has nothing; apibay blocks Worker IPs, so it is
 * normally given the proxied transport.
 * @public
 */
export class ApibayProvider implements TorrentProvider {
  /** Recorded with every lookup this provider answers. */
  public readonly name = 'apibay';
  private readonly http: JsonClient;
  private readonly category: string;

  /**
   * @param opts - Base URL and category overrides.
   * @param fetcher - The transport to reach apibay with.
   */
  public constructor(
    opts: ApibayOptions = {},
    fetcher: typeof fetch = globalThis.fetch,
  ) {
    this.http = new JsonClient(
      opts.baseUrl ?? 'https://apibay.org/q.php',
      fetcher,
    );
    this.category = opts.category ?? '200';
  }

  /**
   * @param imdbId - The film's IMDb id.
   * @returns `error` with the truncated body when the request or decode
   * failed, `empty` for the sentinel row or when no row is usable, else
   * `success` with the mapped torrents.
   */
  public async search(imdbId: string): Promise<LookupResult> {
    const result = await this.http.request(
      { path: '', query: { q: imdbId, cat: this.category }, init: ACCEPT_JSON },
      ApibayResponseSchema,
    );
    if (!result.ok) {
      return {
        status: 'error',
        torrents: [],
        rawResponse: result.raw.slice(0, 4000),
        ...(result.status === undefined ? {} : { httpStatus: result.status }),
        error: result.error,
      };
    }

    const streams = result.value;
    if (streams.length === 1 && streams[0]?.info_hash === EMPTY_HASH) {
      return {
        status: 'empty',
        torrents: [],
        rawResponse: result.raw,
        httpStatus: result.status,
      };
    }

    const torrents = streams
      .map((stream) => this.parseStream(stream))
      .filter((torrent): torrent is ParsedTorrent => torrent !== null);
    return {
      status: torrents.length > 0 ? 'success' : 'empty',
      torrents,
      rawResponse: result.raw,
      httpStatus: result.status,
    };
  }

  /**
   * @param stream - One decoded apibay row.
   * @returns The torrent in the module's shape, or null for a row without a
   * usable info hash.
   */
  public parseStream(stream: ApibayStream): ParsedTorrent | null {
    if (!stream.info_hash || stream.info_hash === EMPTY_HASH) {
      return null;
    }
    const sizeNumber = Number(stream.size);
    const seeders = Number(stream.seeders);
    return {
      infoHash: stream.info_hash.toLowerCase(),
      title: stream.name,
      rawTitle: stream.name,
      source: 'ThePirateBay',
      seeders: Number.isFinite(seeders) ? seeders : null,
      sizeBytes:
        Number.isFinite(sizeNumber) && sizeNumber > 0 ? sizeNumber : null,
      quality: new TorrentNameParser().detectQuality(stream.name),
      isHdr: new TorrentNameParser().detectHdr(stream.name),
      isRemux: new TorrentNameParser().detectRemux(stream.name),
    };
  }
}
