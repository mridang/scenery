/**
 * @packageDocumentation
 *
 * Tests for `rank-films`.
 */

import { describe, expect, it } from '@jest/globals';

import { RankFilms } from '@/domain/workflows';
import { RankingsService } from '@/domain/modules/rankings';
import type { Answer, FilmScore, RankingRun } from '@/domain/modules/rankings';
import type { ScoringFilm } from '@/domain/scoring';
import type { RankingData } from '@/lib/ranking';

const ids = Array.from({ length: 30 }, (_, index) => `tt${index}`);

const films: ScoringFilm[] = ids.map((imdbId) => ({
  imdbId,
  voteAverage: 6,
  voteCount: 10,
  imdbRating: null,
  imdbVotes: null,
  rtScore: null,
  metacriticScore: null,
  budget: null,
  runtime: null,
  popularity: null,
  talentScore: null,
  prestige: false,
  releaseDate: null,
  omdbFetchedAt: null,
  originalLanguage: 'en',
  genreIds: [],
  castIds: [],
  directorIds: [],
}));

/** Twenty answers, half wanted, plus one for a film TMDB does not have. */
const answers = new Map<string, Answer>([
  ...ids
    .slice(0, 20)
    .map((id, index) => [id, index % 2 === 0 ? 2 : 0] as const),
  ['tt999', 2],
]);

const setUp = (given: ReadonlyMap<string, Answer>, returned = ids.length) => {
  const saved: FilmScore[] = [];
  const runs: RankingRun[] = [];
  const asked: RankingData[] = [];
  const rankFilms = new RankFilms(
    new RankingsService({
      answers: async () => given,
      saveAnswer: async () => undefined,
      removeAnswer: async () => false,
      scores: async () => new Map<string, never>(),
      lastAnswerId: async () => 7,
      saveRun: async (run, scores) => {
        runs.push(run);
        saved.push(...scores);
      },
    }),
    { films: async () => films, people: async () => [] },
    {
      run: async (_scorer, data) => {
        asked.push(data);
        return Array.from({ length: returned }, (_, index) => index);
      },
    },
    'release-1',
  );
  return { rankFilms, saved, asked, runs };
};

describe('RankFilms', () => {
  it('trains on the answered films, scores all and records them', async () => {
    const { rankFilms, saved, asked } = setUp(answers);

    expect(await rankFilms.run('lambdamart', new Date())).toBe(30);
    expect(asked[0]!.labels).toHaveLength(20);
    expect(asked[0]!.candidates).toHaveLength(30);
    expect(saved[29]).toEqual({ imdbId: 'tt29', score: 29 });
  });

  it('records what the run was made from', async () => {
    const { rankFilms, runs, asked } = setUp(answers);

    await rankFilms.run('lambdamart', new Date());

    expect(runs[0]).toMatchObject({
      scorer: 'lambdamart',
      version: 'release-1',
      answersThrough: 7,
      settings: expect.stringContaining('rounds=100'),
      input: { films: ids, rows: asked[0]!.rows },
    });
  });

  it('does nothing with too few answers', async () => {
    const { rankFilms, saved, asked } = setUp(new Map([['tt1', 2]]));

    expect(await rankFilms.run('lambdamart', new Date())).toBe(0);
    expect([asked, saved]).toEqual([[], []]);
  });

  it('refuses a result of the wrong size and records nothing', async () => {
    const { rankFilms, saved } = setUp(answers, 3);

    await expect(rankFilms.run('lambdamart', new Date())).rejects.toThrow(
      'returned 3 scores for 30 films',
    );
    expect(saved).toEqual([]);
  });
});
