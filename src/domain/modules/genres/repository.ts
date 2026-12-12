/**
 * @packageDocumentation
 *
 * Database access for the genres module: the `tmdb_genres` table and nothing
 * else.
 */

import { sql } from 'drizzle-orm';

import { tmdbGenres } from './schema';
import type { Database } from '@/lib/cloudflare';
import type { TmdbGenre } from './model';

/** Reads and writes `tmdb_genres` so the service never sees the schema. */
export class GenresRepository {
  /** @param db - The Drizzle client the rows are read from and written to. */
  public constructor(private readonly db: Database) {}

  /** Counts the stored genres, which is how the service tells an empty dictionary from a filled one. */
  public async countGenres(): Promise<number> {
    const row = await this.db
      .select({ n: sql<number>`COUNT(*)` })
      .from(tmdbGenres)
      .get();
    return row?.n ?? 0;
  }

  /**
   * Stores one genre, replacing the name when the id is already there, so a
   * refresh can be repeated safely.
   * @param genre - The genre as TMDB sent it.
   */
  public async upsertGenre(genre: TmdbGenre): Promise<void> {
    await this.db
      .insert(tmdbGenres)
      .values({ id: genre.id, name: genre.name })
      .onConflictDoUpdate({
        target: tmdbGenres.id,
        set: { name: genre.name },
      });
  }
}
