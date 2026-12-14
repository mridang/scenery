import { beforeEach, describe, expect, it } from '@jest/globals';

import { databaseFrom } from '@/domain/db/client';
import { TmdbRepository, TmdbService } from '@/domain/modules/tmdb';
import { APP_MIGRATIONS } from '../../../helpers/db/migrations';
import { sqliteD1 } from '../../../helpers/db/sqlite-d1';
import type { Result } from '@/domain/http/client';
import type {
  PrestigeSource,
  TmdbApi,
  TmdbFindResponse,
  TmdbMovieResponse,
} from '@/domain/modules/tmdb';
import type { DatabaseSync } from 'node:sqlite';

let raw: DatabaseSync;
let repo: TmdbRepository;

beforeEach(() => {
  const built = sqliteD1(...APP_MIGRATIONS);
  raw = built.raw;
  repo = new TmdbRepository(databaseFrom(built.d1));
  raw
    .prepare(
      `INSERT INTO movies (imdb_id, first_seen_at, last_seen_at)
       VALUES ('tt1', '2026-06-01', '2026-06-01'), ('tt2', '2026-06-01', '2026-06-01'),
              ('tt9', '2026-06-01', '2026-06-01'), ('tt1375666', '2026-06-01', '2026-06-01')`,
    )
    .run();
});

const ok = <T>(value: T, body = '{}'): Result<T> => ({
  ok: true,
  value,
  raw: body,
  status: 200,
});
const fail = (error: string, body = ''): Result<never> => ({
  ok: false,
  error,
  raw: body,
  status: 500,
});

/** A TMDB API answering with fixed results. */
class FakeApi implements TmdbApi {
  public constructor(
    private readonly find: Result<TmdbFindResponse>,
    private readonly movie: Result<TmdbMovieResponse> = fail('unused'),
  ) {}

  public readonly findByImdb = async (): Promise<Result<TmdbFindResponse>> =>
    this.find;

  public readonly getMovieWithCredits = async (): Promise<
    Result<TmdbMovieResponse>
  > => this.movie;
}

/** Prestige scores from a plain table. */
class FakePrestige implements PrestigeSource {
  public constructor(
    private readonly scores: Map<number, number> = new Map(),
  ) {}

  public readonly prestigeById = async (): Promise<Map<number, number>> =>
    this.scores;
}

const NO_SEARCH = { search: async () => fail('unused') };

const service = (api: TmdbApi, prestige = new FakePrestige()): TmdbService =>
  new TmdbService(api, repo, prestige, NO_SEARCH);

const row = (imdbId: string): Record<string, unknown> | undefined =>
  raw.prepare('SELECT * FROM tmdb_movies WHERE imdb_id = ?').get(imdbId);

const credits: TmdbMovieResponse = {
  runtime: 148,
  budget: 160_000_000,
  original_language: 'en',
  credits: {
    cast: [{ id: 6193, name: 'Leo', character: 'Cobb' }],
    crew: [{ id: 525, job: 'Director', name: 'Chris' }],
  },
};

describe('TmdbService.enrichMovie', () => {
  it('records an error and returns "error" when /find fails', async () => {
    const verdict = await service(
      new FakeApi(fail('http 500', 'boom')),
    ).enrichMovie('tt1');

    expect(verdict).toBe('error');
    expect(row('tt1')).toMatchObject({
      status: 'error',
      raw_response: 'boom',
      error: 'http 500',
    });
  });

  it('records not-found and returns "not_found" on an empty result set', async () => {
    const verdict = await service(
      new FakeApi(ok({ movie_results: [] }, '{"movie_results":[]}')),
    ).enrichMovie('tt2');

    expect(verdict).toBe('not_found');
    expect(row('tt2')).toMatchObject({ status: 'not_found' });
  });

  it('stores a found movie then its credits and returns "found"', async () => {
    const verdict = await service(
      new FakeApi(
        ok({ movie_results: [{ id: 27_205, title: 'Inception' }] }),
        ok(credits, '{"runtime":148}'),
      ),
    ).enrichMovie('tt1375666');

    expect(verdict).toBe('found');
    expect(row('tt1375666')).toMatchObject({
      status: 'found',
      tmdb_id: 27_205,
      title: 'Inception',
      runtime: 148,
      director: 'Chris',
      cast_ids: '[6193]',
      director_ids: '[525]',
      raw_credits: '{"runtime":148}',
    });
  });

  it('still returns "found" but records a credits error when /movie fails', async () => {
    const verdict = await service(
      new FakeApi(
        ok({ movie_results: [{ id: 27_205 }] }),
        fail('http 502', 'gateway'),
      ),
    ).enrichMovie('tt9');

    expect(verdict).toBe('found');
    expect(row('tt9')).toMatchObject({
      status: 'found',
      error: 'http 502',
      raw_credits: 'gateway',
    });
  });
});

describe('TmdbService.backfillFromRawCredits', () => {
  it('fills columns from stored bodies, counts them and skips unparseable ones', async () => {
    const api = new FakeApi(ok({ movie_results: [{ id: 1 }] }), ok(credits));
    await service(api).enrichMovie('tt1');
    raw
      .prepare(
        `UPDATE tmdb_movies SET budget = NULL, cast_ids = NULL, raw_credits = ? WHERE imdb_id = 'tt1'`,
      )
      .run(JSON.stringify(credits));
    await service(new FakeApi(ok({ movie_results: [{ id: 2 }] }))).enrichMovie(
      'tt2',
    );
    raw
      .prepare(
        `UPDATE tmdb_movies SET raw_credits = 'not json' WHERE imdb_id = 'tt2'`,
      )
      .run();

    expect(await service(api).backfillFromRawCredits()).toBe(1);
    expect(row('tt1')).toMatchObject({
      budget: 160_000_000,
      cast_ids: '[6193]',
    });
  });
});

describe('TmdbService people references', () => {
  it('lists every credited person and the people of one film', async () => {
    const api = new FakeApi(ok({ movie_results: [{ id: 1 }] }), ok(credits));
    await service(api).enrichMovie('tt1');

    expect(await service(api).referencedPeople()).toEqual(new Set([6193, 525]));
    expect(await service(api).peopleForMovie('tt1')).toEqual([6193, 525]);
    expect(await service(api).peopleForMovie('tt404')).toEqual([]);
  });
});

describe('TmdbService.recomputeTalentScores', () => {
  it('scores each film by the best prestige among its people', async () => {
    const api = new FakeApi(ok({ movie_results: [{ id: 1 }] }), ok(credits));
    await service(api).enrichMovie('tt1');
    const scores = new FakePrestige(
      new Map([
        [6193, 2.5],
        [525, 3.5],
        [1, 99],
      ]),
    );

    expect(await service(api, scores).recomputeTalentScores()).toBe(1);
    expect(row('tt1')).toMatchObject({ talent_score: 3.5 });
  });

  it('scores a film with unknown people as zero', async () => {
    const api = new FakeApi(ok({ movie_results: [{ id: 1 }] }), ok(credits));
    await service(api).enrichMovie('tt1');

    await service(api).recomputeTalentScores();

    expect(row('tt1')).toMatchObject({ talent_score: 0 });
  });
});

describe('TmdbService.refreshFigures', () => {
  const film = { imdbId: 'tt1', tmdbId: 5, releaseDate: '2026-01-01' };

  it.each([
    ['answered', ok<TmdbMovieResponse>({ vote_count: 40 }), true, 40],
    ['failed', fail('http 500'), false, null],
  ])('writes only when TMDB %s', async (_name, movie, answered, votes) => {
    await repo.upsertFoundMovie('tt1', { id: 5 }, '{}', '2026-06-01');
    const api = new FakeApi(fail('unused'), movie);
    expect(await service(api).refreshFigures(film)).toBe(answered);
    expect(row('tt1')).toMatchObject({ status: 'found', vote_count: votes });
  });
});

describe('TmdbService.fillCriticScore', () => {
  const hit = {
    title: 'Heat',
    releaseYear: 1995,
    type: 'movie',
    rottenTomatoes: { criticsScore: 84 },
  };

  it.each([
    ['fills a missing score', null, ok({ hits: [hit] }), 84],
    ['keeps a stored score', 10, ok({ hits: [hit] }), 10],
    ['ignores a failed search', null, fail('http 500'), null],
  ])('%s', async (_name, stored, answer, score) => {
    await repo.upsertFoundMovie(
      'tt1',
      { id: 5, title: 'Heat', release_date: '1995-12-15' },
      '{}',
      '2026-06-01',
    );
    raw.prepare('UPDATE tmdb_movies SET rt_score = ?').run(stored);
    const tmdb = new TmdbService(
      new FakeApi(fail('unused')),
      repo,
      new FakePrestige(),
      { search: async () => answer },
    );

    await tmdb.fillCriticScore('tt1');

    expect(row('tt1')).toMatchObject({ rt_score: score });
  });
});
