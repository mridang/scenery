/**
 * @packageDocumentation
 *
 * The rankings module: the owner's answers on films and the scores the scorers
 * gave them. It owns `answer_events`, `ranking_runs` and `ranking_run_scores`, which are only
 * ever added to. It trains nothing:
 * that is the `rank-films` workflow with the container job.
 *
 * @example
 * ```ts
 * const rankings = new RankingsService(new RankingRepository(db));
 * await rankings.answer('tt0111161', 'want');
 * ```
 */

export { RankingsService } from './service';
export { RankingRepository } from './repository';
export { answerEvents, rankingRuns, rankingRunScores } from './schema';
export { ANSWERS } from './model';
export type { Answer, AnswerName, FilmScore, RankingRun } from './model';
export type { RankingStore } from './ports';
