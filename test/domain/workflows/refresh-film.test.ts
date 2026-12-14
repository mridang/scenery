import { describe, expect, it } from '@jest/globals';

import { OmdbService } from '@/domain/modules/omdb';
import { TmdbRepository, TmdbService } from '@/domain/modules/tmdb';
import { databaseFrom } from '@/domain/db/client';
import { RefreshFilm } from '@/domain/workflows';
import { APP_MIGRATIONS } from '../../helpers/db/migrations';
import { sqliteD1 } from '../../helpers/db/sqlite-d1';

describe('RefreshFilm', () => {
  it.each([
    ['both answer', true, true],
    ['OMDb fails', false, false],
  ])(
    'finishes an old film only when %s',
    async (_name, omdbAnswers, finished) => {
      const { d1, raw } = sqliteD1(...APP_MIGRATIONS);
      raw.exec(`
        INSERT INTO movies (imdb_id, first_seen_at, last_seen_at) VALUES ('tt1', '2026-01-01', '2026-01-01');
        INSERT INTO tmdb_movies (imdb_id, status, raw_response, fetched_at, refresh_due_at)
        VALUES ('tt1', 'found', '{}', '2026-01-01', '2026-01-01');
      `);
      const tmdb = new TmdbService(
        {
          findByImdb: async () => ({
            ok: false,
            error: 'unused',
            raw: '',
            status: 500,
          }),
          getMovieWithCredits: async () => ({
            ok: true,
            value: {},
            raw: '{}',
            status: 200,
          }),
        },
        new TmdbRepository(databaseFrom(d1)),
        { prestigeById: async () => new Map<number, number>() },
        { search: async () => ({ ok: false, error: 'unused', raw: '' }) },
      );
      const omdb = new OmdbService(
        {
          fetchByImdb: async () =>
            omdbAnswers
              ? {
                  ok: true,
                  value: {
                    response: 'False',
                    error: null,
                    ratings: {
                      imdb_rating: null,
                      imdb_votes: null,
                      metacritic_score: null,
                      rt_score: null,
                    },
                  },
                  raw: '{}',
                  status: 200,
                }
              : { ok: false, error: 'http 500', raw: '', status: 500 },
        },
        {
          pending: async () => [],
          persist: async () => {},
          merge: async () => {},
        },
      );

      await new RefreshFilm(tmdb, omdb).run({
        imdbId: 'tt1',
        tmdbId: 5,
        releaseDate: '2020-01-01',
      });

      const { refresh_due_at: due } = raw
        .prepare('SELECT refresh_due_at FROM tmdb_movies')
        .get()!;
      expect(due === null).toBe(finished);
    },
  );
});
