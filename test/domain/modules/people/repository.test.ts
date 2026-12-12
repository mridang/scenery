import { beforeEach, describe, expect, it } from '@jest/globals';

import { databaseFrom } from '@/domain/db/client';
import { PeopleRepository } from '@/domain/modules/people';
import { APP_MIGRATIONS } from '../../../helpers/db/migrations';
import { queryPlan, recordStatements } from '../../../helpers/db/plans';
import { sqliteD1 } from '../../../helpers/db/sqlite-d1';
import type { DatabaseSync } from 'node:sqlite';

let d1: D1Database;
let raw: DatabaseSync;

beforeEach(() => {
  const built = sqliteD1(...APP_MIGRATIONS);
  d1 = built.d1;
  raw = built.raw;
});

describe('PeopleRepository (SQLite-backed D1)', () => {
  it('every query on tmdb_people ignores popularity as an access path; there is no index on it', async () => {
    const { d1: recorded, statements } = recordStatements(d1);
    const repo = new PeopleRepository(databaseFrom(recorded));
    await repo.peoplePrestigeMap();
    await repo.knownPeopleIds();
    await repo.stalePeopleIds();
    const plans = statements.flatMap((sql) => queryPlan(raw, sql));
    expect(
      plans.filter((line) => line.includes('tmdb_people_pop_idx')),
    ).toEqual([]);
    const indexes = raw
      .prepare(`SELECT name FROM sqlite_master WHERE type = 'index'`)
      .all()
      .map((row) => row['name']);
    expect(indexes).not.toContain('tmdb_people_pop_idx');
  });

  it('stalePeopleIds reads only the people without a prestige score, through its index', async () => {
    const { d1: recorded, statements } = recordStatements(d1);
    await new PeopleRepository(databaseFrom(recorded)).stalePeopleIds();
    const plans = statements.flatMap((sql) => queryPlan(raw, sql));
    expect(
      plans.some((line) => line.includes('tmdb_people_prestige_idx')),
    ).toBe(true);
    expect(plans.filter((line) => line.includes('TEMP B-TREE'))).toEqual([]);
  });

  it('upsertPerson stores under the fallback id when the response has none, and replaces on a second write', async () => {
    const repo = new PeopleRepository(databaseFrom(d1));
    await repo.upsertPerson({ name: 'A' }, 7, 1.5, 3, '{}', '2026-06-01');
    await repo.upsertPerson(
      { id: 7, name: 'B' },
      7,
      2.5,
      4,
      '{}',
      '2026-06-02',
    );

    expect(await repo.knownPeopleIds()).toEqual(new Set([7]));
    expect(await repo.stalePeopleIds()).toEqual(new Set());
    expect(await repo.peoplePrestigeMap()).toEqual(new Map([[7, 2.5]]));
  });

  it('peoplePrestigeMap falls back to popularity and leaves out people with neither', async () => {
    const repo = new PeopleRepository(databaseFrom(d1));
    raw
      .prepare(
        `INSERT INTO tmdb_people (id, popularity, fetched_at) VALUES (1, 9.5, '2026-06-01'), (2, NULL, '2026-06-01')`,
      )
      .run();

    expect(await repo.peoplePrestigeMap()).toEqual(new Map([[1, 9.5]]));
  });
});
