/**
 * @packageDocumentation
 *
 * The torrents module's database access: the stored torrents of a film and the
 * record of its latest lookup.
 */

import { count, sql } from 'drizzle-orm';

import { torrentLookups, torrents } from './schema';
import type { Database } from '@/lib/cloudflare';
import type {
  LookupResult,
  ResolvedLookup,
  TorrentProviderName,
} from './model';

/**
 * Reads and writes the `torrents` and `torrent_lookups` tables, so no other
 * code needs to know their columns.
 * @public
 */
export class TorrentRepository {
  /** @param db - The database the module's tables live in. */
  public constructor(private readonly db: Database) {}

  /**
   * Store the answer of a lookup: every torrent it found (updating the ones
   * already known) and the lookup record itself. Torrents are written one at
   * a time, in order.
   * @param imdbId - The film the answer is for.
   * @param resolved - The chosen answer from the provider chain.
   */
  public async persist(
    imdbId: string,
    resolved: ResolvedLookup,
  ): Promise<void> {
    const now = new Date().toISOString();
    const { provider, result } = resolved;
    if (result.status === 'success') {
      // eslint-disable-next-line functional/no-loop-statements -- torrents are written one at a time, in order
      for (const torrent of result.torrents) {
        await this.db
          .insert(torrents)
          .values({
            imdb_id: imdbId,
            info_hash: torrent.infoHash,
            title: torrent.title,
            raw_title: torrent.rawTitle,
            source: torrent.source,
            seeders: torrent.seeders,
            size_bytes: torrent.sizeBytes,
            quality: torrent.quality,
            is_hdr: torrent.isHdr ? 1 : 0,
            is_remux: torrent.isRemux ? 1 : 0,
            fetched_at: now,
          })
          .onConflictDoUpdate({
            target: [torrents.imdb_id, torrents.info_hash],
            set: {
              title: torrent.title,
              raw_title: torrent.rawTitle,
              source: torrent.source,
              seeders: torrent.seeders,
              size_bytes: torrent.sizeBytes,
              quality: torrent.quality,
              is_hdr: torrent.isHdr ? 1 : 0,
              is_remux: torrent.isRemux ? 1 : 0,
              fetched_at: now,
            },
          });
      }
    }
    await this.upsertLookup(imdbId, provider, result, now);
  }

  /**
   * Record that a film was looked up: creates the record, or replaces the
   * previous outcome and adds one to the attempt count.
   * @param imdbId - The film the lookup was for.
   * @param provider - The provider whose answer was kept.
   * @param result - The answer that was kept.
   * @param now - The time of the lookup, as an ISO string.
   */
  public async upsertLookup(
    imdbId: string,
    provider: TorrentProviderName,
    result: LookupResult,
    now: string,
  ): Promise<void> {
    await this.db
      .insert(torrentLookups)
      .values({
        imdb_id: imdbId,
        status: result.status,
        searched_at: now,
        attempt_count: 1,
        result_count: result.torrents.length,
        last_error: result.error ?? null,
        raw_response: result.rawResponse,
        provider,
      })
      .onConflictDoUpdate({
        target: torrentLookups.imdb_id,
        set: {
          status: result.status,
          searched_at: now,
          attempt_count: sql`${torrentLookups.attempt_count} + 1`,
          result_count: result.torrents.length,
          last_error: result.error ?? null,
          raw_response: result.rawResponse,
          provider,
        },
      });
  }

  /** @returns How many torrents are stored across all films. */
  public async totalStored(): Promise<number> {
    const rows = await this.db.select({ n: count() }).from(torrents);
    return rows[0]?.n ?? 0;
  }
}
