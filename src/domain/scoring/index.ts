/**
 * @packageDocumentation
 *
 * What a film ranking is made of: the scorers there are, when there are enough
 * answers to train one, and the features it learns from. A new scorer is one
 * entry in {@link SCORER_IDS} and its ranker in the container job, which the
 * compiler requires for every id.
 *
 * @example
 * ```ts
 * const features = new FilmFeatures(films, people, new Date());
 * const rows = features.matrix([...answers.keys()], answers);
 * ```
 */

export { FilmFeatures } from './features';
export type { ScoringFilm, ScoringPerson } from './film';
export { TrainingRule } from './training-rule';

/** Every scorer, by id. The first one orders the homepage. */
export const SCORER_IDS = ['lambdamart'] as const;

/** The id of a scorer. */
export type ScorerId = (typeof SCORER_IDS)[number];
