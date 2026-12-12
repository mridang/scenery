import { beforeEach, describe, expect, it } from '@jest/globals';
import { databaseFrom } from '@/domain/db/client';

import { CatalogCounts } from '@/domain/workflows/read-catalog-counts';
import { APP_MIGRATIONS } from '../../helpers/db/migrations';
import { sqliteD1 } from '../../helpers/db/sqlite-d1';
import { queryPlan, recordStatements } from '../../helpers/db/plans';
import type { Database } from '@/domain/db/client';
import type { DatabaseSync } from 'node:sqlite';

/**
 * Tests for the catalog counts and timestamps: the language counts, the
 * last-update times and the index each of them reads through. Runs against
 * the migrated schema, so the query plans are the ones production gets.
 */
let d1: D1Database;
let raw: DatabaseSync;
let db: Database;

beforeEach(() => {
  const built = sqliteD1(...APP_MIGRATIONS);
  d1 = built.d1;
  raw = built.raw;
  db = databaseFrom(d1);
});

describe('CatalogCounts (SQLite-backed D1)', () => {
  it('loadLanguageCounts counts a movie with no TMDB record under ?', async () => {
    await d1
      .prepare(
        `INSERT INTO movies (imdb_id, first_seen_at, last_seen_at)
         VALUES ('tt5000001', '2026-06-01', '2026-06-01')`,
      )
      .run();

    const counts = await new CatalogCounts(db).loadLanguageCounts();

    expect(counts).toEqual([{ code: '?', count: 1 }]);
  });

  it('loadLastUpdate reports null for every stage on an empty catalog', async () => {
    const last = await new CatalogCounts(db).loadLastUpdate();

    expect(last).toEqual({
      scrapeAt: null,
      scrapeSource: null,
      enrichAt: null,
      torrentsAt: null,
      torrentsProvider: null,
    });
  });

  it.each([
    'page_snapshots_fetched_idx',
    'torrent_lookups_searched_idx',
    'tmdb_movies_fetched_idx',
  ])('loadLastUpdate reads its newest row through %s', async (index) => {
    const { d1: recorded, statements } = recordStatements(d1);
    await new CatalogCounts(databaseFrom(recorded)).loadLastUpdate();
    const plans = statements.flatMap((sql) => queryPlan(raw, sql));
    expect(plans.some((line) => line.includes(index))).toBe(true);
  });

  it('loadLastUpdate needs no temporary sort', async () => {
    const { d1: recorded, statements } = recordStatements(d1);
    await new CatalogCounts(databaseFrom(recorded)).loadLastUpdate();
    const plans = statements.flatMap((sql) => queryPlan(raw, sql));
    expect(plans.filter((line) => line.includes('TEMP B-TREE'))).toEqual([]);
  });
});
