import { beforeEach, describe, expect, it } from '@jest/globals';
import { databaseFrom } from '@/domain/db/client';

import { OmdbRepository, TmdbRepository } from '@/domain/modules/tmdb';
import { APP_MIGRATIONS } from '../../../helpers/db/migrations';
import { sqliteD1 } from '../../../helpers/db/sqlite-d1';
import { queryPlan, recordStatements } from '../../../helpers/db/plans';
import type { Database } from '@/domain/db/client';
import type { DatabaseSync } from 'node:sqlite';

let d1: D1Database;
let raw: DatabaseSync;
let db: Database;

beforeEach(async () => {
  const built = sqliteD1(...APP_MIGRATIONS);
  d1 = built.d1;
  raw = built.raw;
  db = databaseFrom(d1);
});

describe('TmdbRepository people queries (SQLite-backed D1)', () => {
  it('every query on tmdb_people ignores popularity as an access path; there is no index on it', async () => {
    const { d1: recorded, statements } = recordStatements(d1);
    const repo = new TmdbRepository(databaseFrom(recorded));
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
    await new TmdbRepository(databaseFrom(recorded)).stalePeopleIds();
    const plans = statements.flatMap((sql) => queryPlan(raw, sql));
    expect(
      plans.some((line) => line.includes('tmdb_people_prestige_idx')),
    ).toBe(true);
    expect(plans.filter((line) => line.includes('TEMP B-TREE'))).toEqual([]);
  });
});

/** Seed a movie with a TMDB row in the given status and OMDB status. */
async function seed(
  imdb: string,
  status: string,
  omdbStatus: string | null,
): Promise<void> {
  await d1
    .prepare(
      `INSERT INTO movies (imdb_id, first_seen_at, last_seen_at)
       VALUES (?, '2026-06-01', '2026-06-01')`,
    )
    .bind(imdb)
    .run();
  await d1
    .prepare(
      `INSERT INTO tmdb_movies (imdb_id, status, raw_response, fetched_at, omdb_status)
       VALUES (?, ?, '{}', '2026-06-01', ?)`,
    )
    .bind(imdb, status, omdbStatus)
    .run();
}

describe('OmdbRepository (SQLite-backed D1)', () => {
  it('pending lists found movies with no OMDB status or an errored one', async () => {
    await seed('tt3000001', 'found', null);
    await seed('tt3000002', 'found', 'error');
    await seed('tt3000003', 'found', 'ok');
    await seed('tt3000004', 'not_found', null);

    expect(await new OmdbRepository(db).pending(10)).toEqual([
      'tt3000001',
      'tt3000002',
    ]);
  });

  it('pending finds its movies through the partial OMDB index', async () => {
    const { d1: recorded, statements } = recordStatements(d1);
    await new OmdbRepository(databaseFrom(recorded)).pending(10);
    const plans = statements.flatMap((sql) => queryPlan(raw, sql));
    expect(
      plans.some((line) => line.includes('tmdb_movies_omdb_pending_idx')),
    ).toBe(true);
  });
});
