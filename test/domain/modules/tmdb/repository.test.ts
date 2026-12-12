import { beforeEach, describe, expect, it } from '@jest/globals';

import { databaseFrom } from '@/domain/db/client';
import { OmdbRepository, TmdbRepository } from '@/domain/modules/tmdb';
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

describe('OmdbRepository (SQLite-backed D1)', () => {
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
