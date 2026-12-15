/**
 * @packageDocumentation
 *
 * What the rankings module needs from outside it: somewhere to keep answers and
 * scores.
 */

import type { Answer, FilmScore, RankingRun } from './model';

/** Where answers and scores are kept. */
export interface RankingStore {
  /** The answer each film has now. */
  answers(): Promise<ReadonlyMap<string, Answer>>;
  /** The id of the newest answer event; 0 when there is none. */
  lastAnswerId(): Promise<number>;
  /** Add an answer on a film. */
  saveAnswer(imdbId: string, answer: Answer, nowIso: string): Promise<void>;
  /** Add the taking back of a film's answer; false when it has none. */
  removeAnswer(imdbId: string, nowIso: string): Promise<boolean>;
  /** The scores of a scorer's latest run, by film. */
  scores(scorer: string): Promise<ReadonlyMap<string, number>>;
  /** Add a run and its scores, both or neither. */
  saveRun(
    run: RankingRun,
    scores: readonly FilmScore[],
    nowIso: string,
  ): Promise<void>;
}
