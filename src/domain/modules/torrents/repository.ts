import { count, sql } from 'drizzle-orm';

import { torrentLookups, torrents } from './schema';
import type { Database } from '@/lib/cloudflare';
import type {
  LookupResult,
  ResolvedLookup,
  TorrentProviderName,
} from './model';


/** All DB writes for torrent lookups and per-torrent rows. @public */
export class TorrentRepository {
  public constructor(private readonly db: Database) {}

  async persist(imdbId: string, resolved: ResolvedLookup): Promise<void> {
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

  async totalStored(): Promise<number> {
    const rows = await this.db.select({ n: count() }).from(torrents);
    return rows[0]?.n ?? 0;
  }
}
