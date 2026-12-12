/**
 * @packageDocumentation
 *
 * Torrentio's stream addon as a torrent provider. The human `title` carries
 * seeders, size and source in an emoji-delimited line that `parseStream`
 * mines. Built on {@link JsonClient}: fetch and Zod-decode, then map to the
 * module's {@link LookupResult}.
 */

import { JsonClient } from '@/domain/http/client';

import { TorrentNameParser } from './name-parser';
import { TorrentioResponseSchema } from './responses';
import type { TorrentioStream } from './responses';
import type { ProviderOptions } from './types';
import type {
  LookupResult,
  ParsedTorrent,
  TorrentProvider,
} from '@/domain/modules/torrents';

const SEEDERS_LINE = /👤\s*([\d,]+)/u;
const SIZE_LINE = /💾\s*([\d.]+)\s*(GB|MB|TB|KB)/iu;
const SOURCE_LINE = /⚙️\s*(\S+)/u;

/** The number of bytes in each size unit. */
interface UnitBytes {
  readonly [unit: string]: number;
}

const SIZE_UNIT_BYTES: UnitBytes = {
  TB: 1_000_000_000_000,
  GB: 1_000_000_000,
  MB: 1_000_000,
  KB: 1000,
};
const ACCEPT_JSON: RequestInit = { headers: { Accept: 'application/json' } };

/**
 * Asks Torrentio for the torrents of a film. It is the primary source because
 * it has the deepest catalogue and answers from a Worker's own IP.
 * @public
 */
export class TorrentioProvider implements TorrentProvider {
  /** Recorded with every lookup this provider answers. */
  public readonly name = 'torrentio';
  private readonly http: JsonClient;

  /**
   * @param opts - Base URL override.
   * @param fetcher - The transport to reach Torrentio with.
   */
  public constructor(
    opts: ProviderOptions = {},
    fetcher: typeof fetch = globalThis.fetch,
  ) {
    this.http = new JsonClient(
      opts.baseUrl ?? 'https://torrentio.strem.fun/stream/movie',
      fetcher,
    );
  }

  /**
   * @param imdbId - The film's IMDb id.
   * @returns `error` with the truncated body when the request or decode
   * failed, `empty` when no stream has an info hash, else `success` with the
   * mapped torrents.
   */
  public async search(imdbId: string): Promise<LookupResult> {
    const result = await this.http.request(
      { path: `/${imdbId}.json`, init: ACCEPT_JSON },
      TorrentioResponseSchema,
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
    const torrents = (result.value.streams ?? [])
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
   * @param stream - One decoded Torrentio stream.
   * @returns The torrent in the module's shape, or null for a stream without
   * an info hash. Seeders, size and source are read from the emoji lines of
   * the title and are null when a line is missing.
   */
  public parseStream(stream: TorrentioStream): ParsedTorrent | null {
    if (!stream.infoHash) {
      return null;
    }
    const raw = stream.title ?? '';
    const firstLine = raw.split('\n', 1)[0] ?? '';

    const seedersMatch = SEEDERS_LINE.exec(raw);
    const seeders =
      seedersMatch?.[1] === undefined
        ? null
        : Number(seedersMatch[1].replaceAll(',', ''));

    const sizeMatch = SIZE_LINE.exec(raw);
    const sizeBytes =
      sizeMatch?.[1] !== undefined && sizeMatch[2] !== undefined
        ? Number(sizeMatch[1]) * SIZE_UNIT_BYTES[sizeMatch[2].toUpperCase()]!
        : null;

    const sourceMatch = SOURCE_LINE.exec(raw);
    const haystack = `${stream.name ?? ''} ${firstLine}`;

    return {
      infoHash: stream.infoHash.toLowerCase(),
      title: firstLine.trim() || stream.infoHash,
      rawTitle: raw,
      source: sourceMatch?.[1] ?? null,
      seeders,
      sizeBytes,
      quality: new TorrentNameParser().detectQuality(haystack),
      isHdr: new TorrentNameParser().detectHdr(haystack),
      isRemux: new TorrentNameParser().detectRemux(haystack),
    };
  }
}
