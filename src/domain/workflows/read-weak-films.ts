/**
 * @packageDocumentation
 *
 * Read model: the films the home page leaves out because nothing speaks for
 * them: fewer than 100 votes, no known budget and no well-known cast. It runs
 * on each home page view and reads the found films through
 * `tmdb_movies_status_idx`, then up to five people of each low-vote,
 * no-budget film by their primary key.
 */

import { sql } from 'drizzle-orm';

import type { Database } from '@/domain/db/client';

/** Lists the weak films. */
export class ReadWeakFilms {
  /**
   * @param db - The D1 database.
   */
  public constructor(private readonly db: Database) {}

  /** The IMDb ids of the weak films. */
  public async read(): Promise<ReadonlySet<string>> {
    const rows = await this.db.all<{ imdb_id: string }>(sql`
      SELECT t.imdb_id
        FROM tmdb_movies t
       WHERE t.status = 'found'
         AND COALESCE(t.vote_count, 0) < 100
         AND COALESCE(t.budget, 0) = 0
         AND COALESCE((
               SELECT AVG(COALESCE(p.popularity, 0))
                 FROM json_each(COALESCE(t.cast_ids, '[]')) je
                 JOIN tmdb_people p ON p.id = je.value
                WHERE je.key < 5), 0) <= 3
    `);
    return new Set(rows.map((row) => row.imdb_id));
  }
}
