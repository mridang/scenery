/**
 * @packageDocumentation
 *
 * What the rankings module needs from outside it: somewhere to keep answers and
 * scores.
 */

import type { Answer, FilmScore } from './model';

/** Where answers and scores are kept. */
export interface RankingStore {
  /** Every answer, by film. */
  answers(): Promise<ReadonlyMap<string, Answer>>;
  /** Set or replace the answer on a film. */
  saveAnswer(imdbId: string, answer: Answer, nowIso: string): Promise<void>;
  /** Forget the answer on a film; false when there was none. */
  removeAnswer(imdbId: string): Promise<boolean>;
  /** One scorer's scores, by film. */
  scores(scorer: string): Promise<ReadonlyMap<string, number>>;
  /** Set or replace one scorer's scores. */
  saveScores(
    scorer: string,
    scores: readonly FilmScore[],
    nowIso: string,
  ): Promise<void>;
}
