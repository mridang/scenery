import { beforeEach, describe, expect, it } from '@jest/globals';
import { databaseFrom } from '@/domain/db/client';

import { SourcesRepository } from '@/domain/modules/sources';
import { APP_MIGRATIONS } from '../../../helpers/db/migrations';
import { sqliteD1 } from '../../../helpers/db/sqlite-d1';
import { queryPlan, recordStatements } from '../../../helpers/db/plans';
import type { Database } from '@/domain/db/client';
import type { DatabaseSync } from 'node:sqlite';

/**
 * Runs against a SQLite-backed D1 stand-in with the migrations applied, so it
 * exercises the actual ON CONFLICT upsert semantics and the seeded `scnsrc`
 * source.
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

describe('SourcesRepository (SQLite-backed D1)', () => {
  it('nextAttemptNumber counts on from the newest attempt of the page', async () => {
    const repo = new SourcesRepository(db);
    const sourceId = (await repo.findSource('scnsrc'))!.id;
    for (const attemptNumber of [1, 2, 3]) {
      await repo.insertFailedAttempt({
        sourceId,
        pageNumber: 1,
        pageUrl: 'https://example.test/page/1',
        attemptNumber,
        startedAt: '2026-06-01T00:00:00Z',
        finishedAt: '2026-06-01T00:00:01Z',
      });
    }
    expect(await repo.nextAttemptNumber(sourceId, 1)).toBe(4);
    expect(await repo.nextAttemptNumber(sourceId, 2)).toBe(1);
  });

  it('nextAttemptNumber reads the newest attempt through the attempt index', async () => {
    const { d1: recorded, statements } = recordStatements(d1);
    const sourceId = (await new SourcesRepository(db).findSource('scnsrc'))!
      .id;
    await new SourcesRepository(databaseFrom(recorded)).nextAttemptNumber(
      sourceId,
      1,
    );
    const plans = statements.flatMap((sql) => queryPlan(raw, sql));
    expect(
      plans.some((line) => line.includes('fetch_attempts_src_page_idx')),
    ).toBe(true);
    expect(plans.filter((line) => line.includes('TEMP B-TREE'))).toEqual([]);
  });
});
