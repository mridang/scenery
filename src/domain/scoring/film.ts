/**
 * @packageDocumentation
 *
 * What the scoring features are computed from: one film and the people in it.
 */

/** A film TMDB knows. */
export interface ScoringFilm {
  readonly imdbId: string;
  readonly voteAverage: number | null;
  readonly voteCount: number | null;
  readonly imdbRating: number | null;
  readonly imdbVotes: number | null;
  readonly rtScore: number | null;
  readonly metacriticScore: number | null;
  readonly budget: number | null;
  readonly runtime: number | null;
  readonly popularity: number | null;
  readonly talentScore: number | null;
  /** Whether a prestige studio produced it. */
  readonly prestige: boolean;
  readonly releaseDate: string | null;
  readonly omdbFetchedAt: string | null;
  readonly originalLanguage: string | null;
  readonly genreIds: readonly number[];
  readonly castIds: readonly number[];
  readonly directorIds: readonly number[];
}

/** How famous and how acclaimed one person is. */
export interface ScoringPerson {
  readonly id: number;
  readonly popularity: number | null;
  readonly prestigeScore: number | null;
}
