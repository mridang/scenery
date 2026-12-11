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
import type { Database } from '@/domain/db/client';

/**
 * Imdb ids that still need a /find lookup: either no tmdb_movies row yet, or a
 * prior attempt that errored (e.g. hit the per-invocation subrequest cap).
 * 'not_found' rows are intentionally excluded: those are a settled verdict,
 * not a transient failure.
 *
 * @param db - the app's database client
 * @param limit - the most ids to return
 * @returns the pending IMDb ids
 */
export async function readPendingMovies(
  db: Database,
  limit: number,
): Promise<string[]> {
  const rows = await db
    .select({ imdb_id: movies.imdb_id })
    .from(movies)
    .leftJoin(tmdbMovies, eq(tmdbMovies.imdb_id, movies.imdb_id))
    .where(or(isNull(tmdbMovies.imdb_id), eq(tmdbMovies.status, 'error')))
    .limit(limit);
  return rows.map((row) => row.imdb_id);
}
