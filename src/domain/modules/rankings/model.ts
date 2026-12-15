/**
 * @packageDocumentation
 *
 * The data shapes of the rankings module: the owner's answers and a scorer's
 * scores.
 */

/** What the owner can say about a film, and the number each is stored as. */
export const ANSWERS = { skip: 0, maybe: 1, want: 2 } as const;

/** The name of an answer. */
export type AnswerName = keyof typeof ANSWERS;

/** The stored number of an answer. */
export type Answer = (typeof ANSWERS)[AnswerName];

/** One ranking, apart from its scores. */
export interface RankingRun {
  readonly scorer: string;
  /** The deployed release that ran it. */
  readonly version: string;
  /** How the model was set up. */
  readonly settings: string;
  /** The id of the last answer event there was when it started. */
  readonly answersThrough: number;
  /** Everything the model was given, so the run can be repeated. */
  readonly input: unknown;
}

/** One film's score from one scorer. */
export interface FilmScore {
  readonly imdbId: string;
  readonly score: number;
}
