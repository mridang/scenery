/**
 * @packageDocumentation
 *
 * Tests for `ranking`.
 */

import { describe, expect, it } from '@jest/globals';

import { rankedMovies } from '@/app/(site)/_lib/ranking';
import type { Ranking } from '@/app/(site)/_lib/ranking';
import type { ScoredMovie } from '@/domain/workflows';

const movies = ['a', 'b', 'c', 'd'].map(
  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion -- only the id is read
  (imdbId) => ({ row: { imdb_id: imdbId } }) as ScoredMovie,
);

const ids = (over: Partial<Ranking>): string[] =>
  rankedMovies(movies, {
    scores: new Map<string, number>(),
    answers: new Map<string, number>(),
    weak: new Set(),
    showAll: false,
    byScore: false,
    ...over,
  }).map((movie) => movie.row.imdb_id);

describe('rankedMovies', () => {
  it('leaves the list alone with nothing known', () => {
    expect(ids({})).toEqual(['a', 'b', 'c', 'd']);
  });

  it('hides skipped films and weak films nobody answered', () => {
    expect(
      ids({
        answers: new Map([
          ['a', 0],
          ['b', 2],
        ]),
        weak: new Set(['b', 'c']),
      }),
    ).toEqual(['b', 'd']);
  });

  it('shows everything when asked', () => {
    expect(
      ids({
        answers: new Map([['a', 0]]),
        weak: new Set(['c']),
        showAll: true,
      }),
    ).toEqual(['a', 'b', 'c', 'd']);
  });

  it('sorts by learned score, unscored films last', () => {
    expect(
      ids({
        scores: new Map([
          ['c', 2],
          ['b', -1],
        ]),
        byScore: true,
      }),
    ).toEqual(['c', 'b', 'a', 'd']);
  });

  it('keeps the catalog order until there are scores', () => {
    expect(ids({ byScore: true })).toEqual(['a', 'b', 'c', 'd']);
  });
});
