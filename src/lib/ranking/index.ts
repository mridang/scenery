/**
 * @packageDocumentation
 *
 * The contract of a ranking job: what a ranker is given and what it returns.
 * It knows nothing about films. Only types and settings live here, so the Worker can import
 * it without loading a model library; each algorithm has a file of its own,
 * imported by the job that runs it.
 */

/** How the LambdaMART trees are set up; small, because labels are few. */
export const LAMBDAMART = {
  parameters:
    'objective=lambdarank num_leaves=7 learning_rate=0.05 min_data_in_leaf=5 seed=1 num_threads=1 verbosity=-1 deterministic=true',
  rounds: 100,
} as const;

/** A row of numbers, one per feature; null is a missing value. */
export type FeatureRow = readonly (number | null)[];

/** Labelled rows to learn from, and the rows to score with what was learned. */
export interface RankingData {
  /** One row per labelled item. */
  readonly rows: readonly FeatureRow[];
  /** The label of each row; higher is better. */
  readonly labels: readonly number[];
  /** The rows to score. */
  readonly candidates: readonly FeatureRow[];
}

/** One algorithm. */
export interface Ranker {
  /**
   * Train on the labelled rows and score the candidates.
   *
   * @returns One score per candidate, in order; higher ranks first.
   */
  rank(data: RankingData): Promise<readonly number[]>;
}
