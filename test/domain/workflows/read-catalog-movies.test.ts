import { beforeEach, describe, expect, it } from '@jest/globals';
import { databaseFrom } from '@/domain/db/client';

import { CatalogMovies } from '@/domain/workflows/read-catalog-movies';
import { MovieRepository } from '@/domain/modules/movies';
import { SourcesRepository } from '@/domain/modules/sources';
import { APP_MIGRATIONS } from '../../helpers/db/migrations';
import { sqliteD1 } from '../../helpers/db/sqlite-d1';
import { queryPlan, recordStatements } from '../../helpers/db/plans';
import type { Database } from '@/domain/db/client';
import type { DatabaseSync } from 'node:sqlite';

/**
 * Tests for the catalog movie list: ordering, the plan budget, the best
 * torrent and the query plan of the statement that builds it.
 */
let d1: D1Database;
let raw: DatabaseSync;
let db: Database;

beforeEach(async () => {
  const built = sqliteD1(...APP_MIGRATIONS);
  d1 = built.d1;
  raw = built.raw;
  db = databaseFrom(d1);
});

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

describe('CatalogMovies (SQLite-backed D1)', () => {
  /** In SQL, a prestige title outscores a weak one and tiers as 'A'. */
  it('scores and tiers movies in SQL (sort=score)', async () => {
    // Same posted date, so recency is equal and only the signals decide.
    await seedRelease('s-strong', 'tt3000001', '2026-06-01T00:00:00Z');
    await seedRelease('s-weak', 'tt3000002', '2026-06-01T00:00:00Z');

    await d1.batch([
      d1
        .prepare(
          `INSERT INTO tmdb_movies (imdb_id, status, original_language,
             vote_average, vote_count, budget, production_companies,
             raw_response, fetched_at)
           VALUES (?, 'found', 'en', 8.0, 5000, 200000000,
             '[{"id":210099,"name":"Amazon MGM"}]', '{}', '2026-06-03T00:00:00Z')`,
        )
        .bind('tt3000001'),
      d1
        .prepare(
          `INSERT INTO tmdb_movies (imdb_id, status, original_language,
             vote_average, vote_count, budget, raw_response, fetched_at)
           VALUES (?, 'found', 'en', 4.0, 5, 0, '{}', '2026-06-03T00:00:00Z')`,
        )
        .bind('tt3000002'),
    ]);

    const catalog = new CatalogMovies(db);
    const rows = await catalog.loadMovies('all', 'score', 'catalog');

    expect(rows.map((r) => r.imdb_id)).toEqual(['tt3000001', 'tt3000002']);
    expect(rows[0]!.score).toBeGreaterThan(rows[1]!.score);
    expect(rows[0]!.tier).toBe('A'); // prestige studio → A
    expect(rows[0]!.prestige_ids).toContain('210099');
    expect(rows[1]!.prestige_ids).toBeNull();
  });

  /** Plan view budgets disk space with a SQL window function. */
  it('computes the cumulative 1 TB budget in SQL (view=plan)', async () => {
    // Newer first in date order: tt-a (Jun 2) then tt-b (Jun 1).
    await seedRelease('p-a', 'tt4000001', '2026-06-02T00:00:00Z');
    await seedRelease('p-b', 'tt4000002', '2026-06-01T00:00:00Z');

    // Two 600 GB torrents — cumulative 1.2 TB overflows the 1 TB budget,
    // so the second (older) one must not fit.
    const big = 600_000_000_000;
    await d1.batch([
      d1
        .prepare(
          `INSERT INTO torrents (imdb_id, info_hash, title, raw_title,
             size_bytes, seeders, fetched_at)
           VALUES (?, 'hasha', 'A', 'A', ?, 10, '2026-06-03T00:00:00Z')`,
        )
        .bind('tt4000001', big),
      d1
        .prepare(
          `INSERT INTO torrents (imdb_id, info_hash, title, raw_title,
             size_bytes, seeders, fetched_at)
           VALUES (?, 'hashb', 'B', 'B', ?, 10, '2026-06-03T00:00:00Z')`,
        )
        .bind('tt4000002', big),
    ]);

    const catalog = new CatalogMovies(db);
    const rows = await catalog.loadMovies('all', 'date', 'plan');

    expect(rows.map((r) => r.imdb_id)).toEqual(['tt4000001', 'tt4000002']);
    expect(rows.map((r) => r.cum_size_bytes)).toEqual([big, big * 2]);
    expect(rows.map((r) => r.fits)).toEqual([1, 0]);
  });

  it("picks each movie's best torrent and summarises its releases in one pass", async () => {
    await seedRelease('1', 'tt2000003', '2026-06-01T00:00:00Z');
    await seedRelease('2', 'tt2000003', '2026-06-05T00:00:00Z');
    // Both torrents are in the 3-7 GB band; the one with more seeders wins.
    await d1
      .prepare(
        `INSERT INTO torrents
            (imdb_id, info_hash, title, raw_title, seeders, size_bytes, fetched_at)
          VALUES ('tt2000003', 'hash-a', 'Torrent A', 'raw', 5, 4000000000, '2026-06-02'),
                 ('tt2000003', 'hash-b', 'Torrent B', 'raw', 50, 4500000000, '2026-06-02')`,
      )
      .run();

    const movies = await new CatalogMovies(db).loadMovies(
      'all',
      'date',
      'catalog',
    );
    const movie = movies.find((row) => row.imdb_id === 'tt2000003');
    expect(movie).toMatchObject({
      torrent_count: 2,
      best_info_hash: 'hash-b',
      best_torrent_title: 'Torrent B',
      release_count: 2,
      latest_release_title: 'Release 2',
      latest_release_at: '2026-06-05T00:00:00Z',
      first_posted_at: '2026-06-01T00:00:00Z',
      first_post_id: 1,
    });
  });

  it('loadMovies computes its base rows once, not once per use', async () => {
    const { d1: recorded, statements } = recordStatements(d1);
    await new CatalogMovies(databaseFrom(recorded)).loadMovies(
      'all',
      'date',
      'catalog',
    );
    const main = statements.find((sql) => sql.includes('WITH base'))!;
    const plan = queryPlan(raw, main);
    expect(plan.filter((line) => line === 'MATERIALIZE base')).toHaveLength(1);
  });

  it("loadMovies looks up each movie's torrents at most twice", async () => {
    const { d1: recorded, statements } = recordStatements(d1);
    await new CatalogMovies(databaseFrom(recorded)).loadMovies(
      'all',
      'date',
      'catalog',
    );
    const main = statements.find((sql) => sql.includes('WITH base'))!;
    const plan = queryPlan(raw, main);
    // One probe for the best torrent and one for the count, not one per column.
    expect(plan.filter((line) => line.includes('SEARCH tr '))).toHaveLength(2);
  });

  it.each([
    ['all', 'date', 'catalog'],
    ['en', 'score', 'catalog'],
    ['all', 'date', 'plan'],
    ['all', 'score', 'plan'],
  ])(
    'loadMovies(%s, %s, %s) uses no first_seen_at index; there is none to use',
    async (lang, sort, view) => {
      const { d1: recorded, statements } = recordStatements(d1);
      await new CatalogMovies(databaseFrom(recorded)).loadMovies(
        lang,
        sort,
        view,
      );
      const plans = statements.flatMap((sql) => queryPlan(raw, sql));
      expect(plans.filter((line) => line.includes('first_seen'))).toEqual([]);
      const indexes = raw
        .prepare(`SELECT name FROM sqlite_master WHERE type = 'index'`)
        .all()
        .map((row) => row['name']);
      expect(indexes).not.toContain('releases_first_seen_idx');
    },
  );
});
