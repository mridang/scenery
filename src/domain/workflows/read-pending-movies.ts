/**
 * @packageDocumentation
 *
 * Read model: the films still waiting for their TMDB lookup. It joins the
 * movies table (movies module) with `tmdb_movies` (tmdb module) in one query,
 * which cannot be split without a schema change, so it reads the combined
 * schema directly. Listed as an exception to the workflow rules.
 */

import { eq, isNull, or } from 'drizzle-orm';

import { movies, tmdbMovies } from '@/domain/db/schema';
import type { Database } from '@/lib/cloudflare';

/**
 * Finds the films the TMDB enrichment step still owes work on, so a run can
 * resume where an earlier, interrupted run stopped.
 */
export class ReadPendingMovies {
  /**
   * @param db - The D1 database; this read model queries it directly.
   */
  constructor(private readonly db: Database) {}

  /**
   * Imdb ids that still need a /find lookup: either no tmdb_movies row yet, or a
   * prior attempt that errored (e.g. hit the per-invocation subrequest cap).
   * 'not_found' rows are intentionally excluded: those are a settled verdict,
   * not a transient failure.
   *
   * @param limit - the most ids to return
   * @returns the pending IMDb ids
   */
  async read(limit: number): Promise<string[]> {
    const rows = await this.db
      .select({ imdb_id: movies.imdb_id })
      .from(movies)
      .leftJoin(tmdbMovies, eq(tmdbMovies.imdb_id, movies.imdb_id))
      .where(or(isNull(tmdbMovies.imdb_id), eq(tmdbMovies.status, 'error')))
      .limit(limit);
    return rows.map((row) => row.imdb_id);
  }
}
