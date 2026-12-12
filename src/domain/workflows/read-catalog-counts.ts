/**
 * @packageDocumentation
 *
 * The small reads behind the catalog page: the language counts, the genre
 * names, the header counters and the last-update times. Each one is a single
 * query or a short set of them, separate from the scored movie list.
 */

import { count, desc, eq, isNull, max, sql } from 'drizzle-orm';

import {
  fetchAttempts,
  movies,
  pageSnapshots,
  releases,
  sources,
  tmdbGenres,
  tmdbMovies,
  torrentLookups,
} from '@/domain/db/schema';

import type { CatalogStats, LangCount, LastUpdate } from './catalog-types';
import type { Database } from '@/domain/db/client';

/**
 * Reads the catalog's counts and timestamps for the page header and the
 * language filter. Read-only, and each method is independent of the others.
 * @public
 */
export class CatalogCounts {
  /**
   * @param db - The D1 database the counts are read from.
   */
  public constructor(private readonly db: Database) {}

  /**
   * Counts the catalog's movies per original language, most common first.
   * Movies without a TMDB record are counted under `?`, the same placeholder
   * the tier uses for unknown rows.
   */
  public async loadLanguageCounts(): Promise<LangCount[]> {
    const code = sql<string>`COALESCE(${tmdbMovies.original_language}, '?')`;
    const rows = await this.db
      .select({ code, count: count() })
      .from(movies)
      .leftJoin(tmdbMovies, eq(tmdbMovies.imdb_id, movies.imdb_id))
      .groupBy(code)
      .orderBy(desc(count()));
    return rows.map((row) => ({ code: row.code, count: row.count }));
  }

  /**
   * Maps every TMDB genre id to its display name. Callers look a movie's genre
   * ids up in this map and must skip any id that has no entry.
   */
  public async loadGenres(): Promise<Map<number, string>> {
    const rows = await this.db
      .select({ id: tmdbGenres.id, name: tmdbGenres.name })
      .from(tmdbGenres);
    return new Map(rows.map((genre) => [genre.id, genre.name]));
  }

  /**
   * The header counters: releases, movies, page snapshots, failed fetch
   * attempts, and how many movies TMDB found, did not find, or has not been
   * asked about yet. The counts run in parallel, and a missing row counts as
   * zero.
   */
  public async loadStats(): Promise<CatalogStats> {
    const scalar = async (query: Promise<{ n: number }[]>): Promise<number> => {
      const [row] = await query;
      return row?.n ?? 0;
    };
    const [
      releaseCount,
      movieCount,
      snapshotCount,
      failedAttempts,
      tmdbFound,
      tmdbNotFound,
      tmdbPending,
    ] = await Promise.all([
      scalar(this.db.select({ n: count() }).from(releases)),
      scalar(this.db.select({ n: count() }).from(movies)),
      scalar(this.db.select({ n: count() }).from(pageSnapshots)),
      scalar(
        this.db
          .select({ n: count() })
          .from(fetchAttempts)
          .where(eq(fetchAttempts.status, 'failed')),
      ),
      scalar(
        this.db
          .select({ n: count() })
          .from(tmdbMovies)
          .where(eq(tmdbMovies.status, 'found')),
      ),
      scalar(
        this.db
          .select({ n: count() })
          .from(tmdbMovies)
          .where(eq(tmdbMovies.status, 'not_found')),
      ),
      scalar(
        this.db
          .select({ n: count() })
          .from(movies)
          .leftJoin(tmdbMovies, eq(tmdbMovies.imdb_id, movies.imdb_id))
          .where(isNull(tmdbMovies.imdb_id)),
      ),
    ]);
    return {
      releases: releaseCount,
      movies: movieCount,
      snapshots: snapshotCount,
      failed_attempts: failedAttempts,
      tmdb_found: tmdbFound,
      tmdb_not_found: tmdbNotFound,
      tmdb_pending: tmdbPending,
    };
  }

  /**
   * When each pipeline stage last ran: the newest page snapshot and the source
   * it came from, the newest TMDB fetch, and the newest torrent search and its
   * provider. Each value is null when that stage has never run.
   */
  public async loadLastUpdate(): Promise<LastUpdate> {
    const [scrape] = await this.db
      .select({ at: pageSnapshots.fetched_at, slug: sources.slug })
      .from(pageSnapshots)
      .innerJoin(sources, eq(sources.id, pageSnapshots.source_id))
      .orderBy(desc(pageSnapshots.fetched_at))
      .limit(1);
    const [enrich] = await this.db
      .select({ at: max(tmdbMovies.fetched_at) })
      .from(tmdbMovies);
    const [torrents] = await this.db
      .select({
        at: torrentLookups.searched_at,
        provider: torrentLookups.provider,
      })
      .from(torrentLookups)
      .orderBy(desc(torrentLookups.searched_at))
      .limit(1);
    return {
      scrapeAt: scrape?.at ?? null,
      scrapeSource: scrape?.slug ?? null,
      enrichAt: enrich?.at ?? null,
      torrentsAt: torrents?.at ?? null,
      torrentsProvider: torrents?.provider ?? null,
    };
  }
}
