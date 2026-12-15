/**
 * @packageDocumentation
 *
 * The rules of the rankings module: what an answer is and what a scorer's
 * scores are.
 */

import { ANSWERS } from './model';
import type { Answer, AnswerName, FilmScore, RankingRun } from './model';
import type { RankingStore } from './ports';

/** Keeps the owner's answers and the scorers' scores. */
export class RankingsService {
  /**
   * @param store - Where they are kept.
   */
  public constructor(private readonly store: RankingStore) {}

  /** The answer each film has now. */
  public async answers(): Promise<ReadonlyMap<string, Answer>> {
    return this.store.answers();
  }

  /** Where the answer history ends now. */
  public async lastAnswerId(): Promise<number> {
    return this.store.lastAnswerId();
  }

  /** Answer a film; earlier answers are kept. */
  public async answer(imdbId: string, name: AnswerName): Promise<void> {
    await this.store.saveAnswer(
      imdbId,
      ANSWERS[name],
      new Date().toISOString(),
    );
  }

  /** Take an answer back; false when there was none. */
  public async retract(imdbId: string): Promise<boolean> {
    return this.store.removeAnswer(imdbId, new Date().toISOString());
  }

  /** The scores of a scorer's latest run, by film. */
  public async scores(scorer: string): Promise<ReadonlyMap<string, number>> {
    return this.store.scores(scorer);
  }

  /** Keep a run; earlier runs are kept. */
  public async record(
    run: RankingRun,
    scores: readonly FilmScore[],
  ): Promise<void> {
    await this.store.saveRun(run, scores, new Date().toISOString());
  }
}
