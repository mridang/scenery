import { beforeEach, describe, expect, it } from '@jest/globals';
import { databaseFrom } from '@/domain/db/client';

import { CatalogQueries } from '@/domain/workflows/read-catalog-sql';
import { MovieRepository } from '@/domain/modules/movies';
import { SourcesRepository } from '@/domain/modules/sources';
import { APP_MIGRATIONS } from '../../helpers/db/migrations';
import { sqliteD1 } from '../../helpers/db/sqlite-d1';
import type { Database } from '@/domain/db/client';

const COLLATOR = new Intl.Collator();

/**
 * Tests for the catalog read model's entry point, {@link CatalogQueries}. Each
 * query is covered by its own unit test; this file checks that the composed
 * class answers the movie list and the counters from one seeded database.
 */
let d1: D1Database;
let db: Database;

beforeEach(() => {
  const built = sqliteD1(...APP_MIGRATIONS);
  d1 = built.d1;
  db = databaseFrom(d1);
});

/** Seed a release for the seeded `scnsrc` source. */
async function seedRelease(
  extension: string,
  imdb: string,
  postedAt: string,
): Promise<void> {
  const sourceId = (await new SourcesRepository(db).findSource('scnsrc'))!.id;
  await new MovieRepository(db).upsertRelease(
    sourceId,
    {
      externalId: extension,
      imdbId: imdb,
      title: `Release ${extension}`,
      url: `https://example.test/${extension}`,
      postHtml: '<p>body</p>',
      postedAt,
    },
    postedAt,
  );
}

describe('CatalogQueries (SQLite-backed D1)', () => {
  it('loadMovies filters by language and loadStats counts the catalog', async () => {
    await seedRelease('en-1', 'tt2000001', '2026-06-01T00:00:00Z');
    await seedRelease('hi-1', 'tt2000002', '2026-06-02T00:00:00Z');

    // Enrich only the English movie so the language filter has a target.
    await d1
      .prepare(
        `INSERT INTO tmdb_movies
            (imdb_id, status, original_language, raw_response, fetched_at)
          VALUES (?, 'found', 'en', '{}', '2026-06-03T00:00:00Z')`,
      )
      .bind('tt2000001')
      .run();

    const catalog = new CatalogQueries(db);

    const all = await catalog.loadMovies('all', 'date', 'catalog');
    expect(
      all.map((m) => m.imdb_id).toSorted((a, b) => COLLATOR.compare(a, b)),
    ).toEqual(['tt2000001', 'tt2000002']);

    const english = await catalog.loadMovies('en', 'date', 'catalog');
    expect(english).toHaveLength(1);
    expect(english[0]?.imdb_id).toBe('tt2000001');

    const stats = await catalog.loadStats();
    expect(stats.movies).toBe(2);
    expect(stats.releases).toBe(2);
    expect(stats.tmdb_found).toBe(1);
    expect(stats.tmdb_pending).toBe(1);
  });
});
