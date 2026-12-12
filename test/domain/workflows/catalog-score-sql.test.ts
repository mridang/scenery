import { describe, expect, it } from '@jest/globals';
import { SQLiteSyncDialect } from 'drizzle-orm/sqlite-core';

import { CatalogScoreSql } from '@/domain/workflows/catalog-score-sql';

/**
 * Tests for the scoring fragments of the catalog query. They are rendered to
 * SQL text without a database, so these checks cover the fragments alone; the
 * ordering and tiers they produce are covered by the movie-list tests.
 */
const dialect = new SQLiteSyncDialect();
const scoring = new CatalogScoreSql();

describe('CatalogScoreSql', () => {
  it.each(['weighted', 'hasPrestige', 'score', 'tier', 'prestigeIds'] as const)(
    '%s binds no parameters, so it can sit in any statement',
    (method) => {
      expect(dialect.sqlToQuery(scoring[method]()).params).toEqual([]);
    },
  );

  it('inlines the prestige studio ids as literals', () => {
    const { sql } = dialect.sqlToQuery(scoring.prestigeIds());
    expect(sql).toContain('210099');
  });

  it('inlines the vote prior the rating is weighted by', () => {
    const { sql } = dialect.sqlToQuery(scoring.weighted());
    expect(sql).toContain('50.0');
  });
});
