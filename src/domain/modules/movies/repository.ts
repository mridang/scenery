/**
 * @packageDocumentation
 *
 * Database access for the movies module: the film rows and the release posts
 * recorded against them.
 */

import { eq, sql } from 'drizzle-orm';

import { movies, releases } from './schema';
import type { ReleaseInput } from './model';
import type { MoviesStore } from './ports';
import type { Database } from '@/lib/cloudflare';

/**
 * Reads and writes the `movies` and `releases` tables over D1.
 * @public
 */
export class MovieRepository implements MoviesStore {
  /**
   * @param db - The D1 database holding films and releases.
   */
  public constructor(private readonly db: Database) {}

  /** Whether the film exists: one primary key lookup. */
  public async has(imdbId: string): Promise<boolean> {
    const row = await this.db
      .select({ imdbId: movies.imdb_id })
      .from(movies)
      .where(eq(movies.imdb_id, imdbId))
      .get();
    return row !== undefined;
  }

  /**
   * Writes the film, the release and the film's refreshed newest post time in
   * one batch, so a film never shows a stale newest time.
   */
  public async upsertRelease(
    sourceId: number,
    release: ReleaseInput,
    now: string,
  ): Promise<void> {
    const upsertMovie = this.db
      .insert(movies)
      .values({
        imdb_id: release.imdbId,
        first_seen_at: now,
        last_seen_at: now,
      })
      .onConflictDoUpdate({
        target: movies.imdb_id,
        set: { last_seen_at: now },
      });

    const upsertReleaseRow = this.db
      .insert(releases)
      .values({
        source_id: sourceId,
        external_id: release.externalId,
        imdb_id: release.imdbId,
        title: release.title,
        url: release.url,
        posted_at: release.postedAt ?? null,
        posted_at_raw: release.postedAtRaw ?? null,
        categories: release.categories
          ? JSON.stringify(release.categories)
          : null,
        author: release.author ?? null,
        image_url: release.imageUrl ?? null,
        excerpt: release.excerpt ?? null,
        post_html: release.postHtml,
        first_seen_at: now,
        last_seen_at: now,
      })
      .onConflictDoUpdate({
        target: [releases.source_id, releases.external_id],
        set: {
          imdb_id: release.imdbId,
          title: release.title,
          url: release.url,
          posted_at: release.postedAt ?? null,
          posted_at_raw: release.postedAtRaw ?? null,
          categories: release.categories
            ? JSON.stringify(release.categories)
            : null,
          author: release.author ?? null,
          image_url: release.imageUrl ?? null,
          excerpt: release.excerpt ?? null,
          post_html: release.postHtml,
          last_seen_at: now,
        },
      });

    // Recomputed, not only raised: a re-scrape can move posted_at back.
    const refreshNewest = this.db
      .update(movies)
      .set({
        newest_posted_at: sql`
          (SELECT MAX(COALESCE(${releases.posted_at}, ${releases.first_seen_at}))
                    FROM ${releases} WHERE ${releases.imdb_id} = ${release.imdbId})
        `,
      })
      .where(eq(movies.imdb_id, release.imdbId));

    await this.db.batch([upsertMovie, upsertReleaseRow, refreshNewest]);
  }
}
