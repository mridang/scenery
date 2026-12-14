import { beforeEach, describe, expect, it } from '@jest/globals';

import { databaseFrom } from '@/domain/db/client';
import { OmdbRepository, TmdbRepository } from '@/domain/modules/tmdb';
import { APP_MIGRATIONS, migrationSql } from '../../../helpers/db/migrations';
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

describe('TmdbRepository (SQLite-backed D1)', () => {
  it('upsertFoundMovie derives the release year and clears an earlier error', async () => {
    const repo = new TmdbRepository(databaseFrom(d1));
    raw
      .prepare(
        `INSERT INTO movies (imdb_id, first_seen_at, last_seen_at) VALUES ('tt1', '2026-06-01', '2026-06-01')`,
      )
      .run();
    await repo.recordMovieError('tt1', '{}', 'boom', '2026-06-01');
    await repo.upsertFoundMovie(
      'tt1',
      { id: 5, release_date: '2010-07-16' },
      '{}',
      '2026-06-02',
    );

    expect(
      raw
        .prepare(
          'SELECT status, release_year, error FROM tmdb_movies WHERE imdb_id = ?',
        )
        .get('tt1'),
    ).toEqual({ status: 'found', release_year: 2010, error: null });
  });

  it('fillMissingColumns keeps a value that is already stored', async () => {
    const repo = new TmdbRepository(databaseFrom(d1));
    await seed('tt2', 'found', null);
    raw
      .prepare(
        `UPDATE tmdb_movies SET original_language = 'fr' WHERE imdb_id = 'tt2'`,
      )
      .run();

    await repo.fillMissingColumns('tt2', {
      original_language: 'en',
      credits: { cast: [{ id: 1 }] },
    });

    expect(
      raw
        .prepare(
          'SELECT original_language, cast_ids FROM tmdb_movies WHERE imdb_id = ?',
        )
        .get('tt2'),
    ).toEqual({ original_language: 'fr', cast_ids: '[1]' });
  });
});

describe('TmdbRepository refresh', () => {
  const dueAt = (imdb: string, at: string | null): void => {
    raw
      .prepare(
        'UPDATE tmdb_movies SET tmdb_id = 7, refresh_due_at = ? WHERE imdb_id = ?',
      )
      .run(at, imdb);
  };

  it('dueForRefresh lists due films, the longest overdue first', async () => {
    await seed('tt1', 'found', 'found');
    await seed('tt2', 'found', 'found');
    await seed('tt3', 'found', 'found');
    await seed('tt4', 'found', 'found');
    dueAt('tt1', '2026-06-03T00:00:00.000Z');
    dueAt('tt2', '2026-06-01T00:00:00.000Z');
    dueAt('tt3', '2026-07-01T00:00:00.000Z');
    dueAt('tt4', null);

    const due = await new TmdbRepository(databaseFrom(d1)).dueForRefresh(
      '2026-06-10T00:00:00.000Z',
      10,
    );
    expect(due.map((film) => film.imdbId)).toEqual(['tt2', 'tt1']);
  });

  it('dueForRefresh reads through the partial index without a sort', async () => {
    const { d1: recorded, statements } = recordStatements(d1);
    await new TmdbRepository(databaseFrom(recorded)).dueForRefresh('x', 10);
    const plan = queryPlan(raw, statements[0]!).join('\n');
    expect(plan).toContain('tmdb_movies_refresh_due_idx');
    expect(plan).not.toContain('TEMP B-TREE');
  });

  it('updateFigures keeps a stored value the answer lacks', async () => {
    await seed('tt1', 'found', 'found');
    raw.prepare('UPDATE tmdb_movies SET budget = 500, vote_count = 3').run();
    await new TmdbRepository(databaseFrom(d1)).updateFigures('tt1', {
      budget: 0,
      vote_count: 40,
    });
    expect(
      raw.prepare('SELECT budget, vote_count FROM tmdb_movies').get(),
    ).toEqual({ budget: 500, vote_count: 40 });
  });
});

describe('the refresh_due_at migration', () => {
  it('makes due only the films last asked before day 30', () => {
    const migration = '0020_refresh_due.sql';
    const before = sqliteD1(
      ...APP_MIGRATIONS.slice(0, APP_MIGRATIONS.indexOf(migration)),
    ).raw;
    const insert = (
      imdb: string,
      released: string,
      asked: string | null,
    ): void => {
      before
        .prepare(
          `INSERT INTO movies (imdb_id, first_seen_at, last_seen_at)
           VALUES (?, '2026-06-01', '2026-06-01')`,
        )
        .run(imdb);
      before
        .prepare(
          `INSERT INTO tmdb_movies
             (imdb_id, status, raw_response, fetched_at, release_date, omdb_fetched_at)
           VALUES (?, 'found', '{}', '2026-06-01T06:00:00.000Z', ?, ?)`,
        )
        .run(imdb, released, asked);
    };
    insert('early', '2026-05-31', '2026-06-01T06:00:00.000Z');
    insert('late', '2026-01-01', '2026-06-01T06:00:00.000Z');
    insert('undated', '', null);
    before.exec(migrationSql(migration));

    expect(
      before
        .prepare(
          'SELECT imdb_id FROM tmdb_movies WHERE refresh_due_at IS NOT NULL ORDER BY imdb_id',
        )
        .all(),
    ).toEqual([{ imdb_id: 'early' }, { imdb_id: 'undated' }]);
  });
});

describe('OmdbRepository (SQLite-backed D1)', () => {
  it('merge never erases a score the new answer lacks', async () => {
    await seed('tt1', 'found', 'found');
    raw.prepare('UPDATE tmdb_movies SET rt_score = 65').run();
    await new OmdbRepository(databaseFrom(d1)).merge(
      'tt1',
      {
        status: 'found',
        raw: '{}',
        ratings: {
          imdb_rating: 5.7,
          imdb_votes: null,
          metacritic_score: null,
          rt_score: null,
        },
      },
      '2026-07-01',
    );
    expect(
      raw.prepare('SELECT imdb_rating, rt_score FROM tmdb_movies').get(),
    ).toEqual({ imdb_rating: 5.7, rt_score: 65 });
  });

  it('pending lists found movies with no OMDB status or an errored one', async () => {
    await seed('tt3000001', 'found', null);
    await seed('tt3000002', 'found', 'error');
    await seed('tt3000003', 'found', 'ok');
    await seed('tt3000004', 'not_found', null);

    expect(await new OmdbRepository(databaseFrom(d1)).pending(10)).toEqual([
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

  it('persist writes the status, raw body and the four scores', async () => {
    await seed('tt4', 'found', null);

    await new OmdbRepository(databaseFrom(d1)).persist(
      'tt4',
      {
        status: 'found',
        ratings: {
          imdb_rating: 8.1,
          imdb_votes: 100,
          metacritic_score: 70,
          rt_score: 80,
        },
        raw: 'body',
      },
      '2026-06-03',
    );

    expect(
      raw
        .prepare(
          'SELECT omdb_status, omdb_raw, imdb_rating, rt_score FROM tmdb_movies WHERE imdb_id = ?',
        )
        .get('tt4'),
    ).toEqual({
      omdb_status: 'found',
      omdb_raw: 'body',
      imdb_rating: 8.1,
      rt_score: 80,
    });
  });
});
