/**
 * @packageDocumentation
 *
 * The rankings module: the owner's answers on films and the scores the scorers
 * gave them. It owns `film_answers` and `ranking_scores`. It trains nothing:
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
export { filmAnswers, rankingScores } from './schema';
export { ANSWERS } from './model';
export type { Answer, AnswerName, FilmScore } from './model';
export type { RankingStore } from './ports';
