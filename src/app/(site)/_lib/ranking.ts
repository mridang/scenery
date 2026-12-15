/**
 * What the owner's answers and the learned scores do to the home page's list.
 */

import type { ScoredMovie } from '@/domain/workflows';

/** What is known about the films beyond the catalog. */
export interface Ranking {
  readonly scores: ReadonlyMap<string, number>;
  readonly answers: ReadonlyMap<string, number>;
  readonly weak: ReadonlySet<string>;
  /** Show the skipped and weak films too. */
  readonly showAll: boolean;
  /** Whether the list is sorted by score. */
  readonly byScore: boolean;
}

/** The answer that means "skip". */
const SKIP = 0;

/**
 * Drops the skipped films, and the weak ones the owner has not asked for.
 * Sorted by score, films with a learned score come first in its order and the
 * rest keep the catalog's order.
 */
export function rankedMovies(
  movies: readonly ScoredMovie[],
  ranking: Ranking,
): readonly ScoredMovie[] {
  const { scores, answers, weak, showAll, byScore } = ranking;
  const shown = showAll
    ? movies
    : movies.filter((movie) => {
        const answer = answers.get(movie.row.imdb_id);
        return answer === undefined
          ? !weak.has(movie.row.imdb_id)
          : answer !== SKIP;
      });
  if (!byScore || scores.size === 0) {
    return shown;
  }
  const rank = (movie: ScoredMovie): number =>
    scores.get(movie.row.imdb_id) ?? -Number.MAX_VALUE;
  return shown.toSorted((a, b) => rank(b) - rank(a));
}
