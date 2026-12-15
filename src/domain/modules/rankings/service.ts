/**
 * @packageDocumentation
 *
 * The rules of the rankings module: what an answer is and what a scorer's
 * scores are.
 */

import { ANSWERS } from './model';
import type { Answer, AnswerName, FilmScore } from './model';
import type { RankingStore } from './ports';

/** Keeps the owner's answers and the scorers' scores. */
export class RankingsService {
  /**
   * @param store - Where they are kept.
   */
  public constructor(private readonly store: RankingStore) {}

  /** Every answer, by film. */
  public async answers(): Promise<ReadonlyMap<string, Answer>> {
    return this.store.answers();
  }

  /** Set or replace the answer on a film. */
  public async answer(imdbId: string, name: AnswerName): Promise<void> {
    await this.store.saveAnswer(
      imdbId,
      ANSWERS[name],
      new Date().toISOString(),
    );
  }

  /** Take an answer back; false when there was none. */
  public async retract(imdbId: string): Promise<boolean> {
    return this.store.removeAnswer(imdbId);
  }

  /** One scorer's scores, by film. */
  public async scores(scorer: string): Promise<ReadonlyMap<string, number>> {
    return this.store.scores(scorer);
  }

  /** Keep what a scorer returned. */
  public async record(
    scorer: string,
    scores: readonly FilmScore[],
  ): Promise<void> {
    await this.store.saveScores(scorer, scores, new Date().toISOString());
  }
}
