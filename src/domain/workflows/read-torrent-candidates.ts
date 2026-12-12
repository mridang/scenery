/**
 * @packageDocumentation
 *
 * Read model: the films that are due a torrent lookup. It joins the movies
 * table (movies module) with `torrent_lookups` (torrents module) through a
 * NOT EXISTS probe that leans on the `movies_newest_posted_idx` index, which
 * cannot be split without a schema change, so it reads the combined schema
 * directly. Listed as an exception to the workflow rules.
 */

import { and, asc, count, eq, gt, lte, ne, notExists } from 'drizzle-orm';

import { movies, torrentLookups } from '@/domain/db/schema';
import type { Database } from '@/lib/cloudflare';

/** How long a post must age before seeders are worth looking up. */
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/** The films due a lookup, and how many were held back as too fresh. */
export interface TorrentCandidates {
  readonly imdbIds: readonly string[];
  readonly tooFresh: number;
}

/**
 * Decides which films the torrent pipeline should look up next. It is the one
 * place that knows about the 24 hour settling period, so the cron run and the
 * operator-triggered run agree on what "due" means.
 */
export class ReadTorrentCandidates {
  /**
   * @param db - The D1 database; this read model queries it directly.
   */
  constructor(private readonly db: Database) {}

  /**
   * IDs to look up: movies whose newest release was POSTED at least 24h ago
   * (seeders accumulate from public-post time, not from when we happened to
   * scrape it) and that haven't been successfully looked up. `force` bypasses
   * the maturity gate entirely.
   *
   * The gate is `movies.newest_posted_at`, the MAX(posted_at) across the movie's
   * releases (first_seen_at when a source didn't expose a date). Index
   * `movies_newest_posted_idx` gives the movies past the cutoff in order, so a
   * run reads those movies and their lookup probes, not every release.
   *
   * @param limit - the most candidates to return
   * @param force - skip the 24h maturity gate
   * @returns the candidate ids, and the count of films not yet 24h old
   */
  async read(limit: number, force = false): Promise<TorrentCandidates> {
    const cutoff = new Date(Date.now() - ONE_DAY_MS).toISOString();
    const freshness = force ? undefined : lte(movies.newest_posted_at, cutoff);
    const rows = await this.db
      .select({ imdb_id: movies.imdb_id })
      .from(movies)
      .where(
        and(
          notExists(
            this.db
              .select({ one: torrentLookups.imdb_id })
              .from(torrentLookups)
              .where(
                and(
                  eq(torrentLookups.imdb_id, movies.imdb_id),
                  ne(torrentLookups.status, 'error'),
                ),
              ),
          ),
          freshness,
        ),
      )
      .orderBy(asc(movies.newest_posted_at))
      .limit(limit);
    const tooFreshCutoff = new Date(Date.now() - ONE_DAY_MS).toISOString();
    const fresh = await this.db
      .select({ n: count() })
      .from(movies)
      .where(
        and(
          notExists(
            this.db
              .select({ one: torrentLookups.imdb_id })
              .from(torrentLookups)
              .where(eq(torrentLookups.imdb_id, movies.imdb_id)),
          ),
          gt(movies.newest_posted_at, tooFreshCutoff),
        ),
      );
    return {
      imdbIds: rows.map((row) => row.imdb_id),
      tooFresh: fresh[0]?.n ?? 0,
    };
  }
}
