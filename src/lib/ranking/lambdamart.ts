/**
 * @packageDocumentation
 *
 * LambdaMART, the learning-to-rank form of gradient-boosted trees, through the
 * WebAssembly build of LightGBM. It loads the library, so only the container
 * job imports it.
 */

import lightgbm from '@wlearn/lightgbm';

import type { FeatureRow, Ranker, RankingData } from '.';

/** Small trees, because the labels number in the hundreds at most. */
const PARAMETERS =
  'objective=lambdarank num_leaves=7 learning_rate=0.05 min_data_in_leaf=5 seed=1 num_threads=1 verbosity=-1 deterministic=true';

/** How many trees are grown. */
const ROUNDS = 100;

/** LightGBM's code for 32-bit integers, the type of a group's size. */
const INT32 = 2;

/** Trains LambdaMART with all the labelled rows as one group. */
export class LambdaMartRanker implements Ranker {
  /** Grow the trees on the labelled rows and score the candidates. */
  public async rank(data: RankingData): Promise<readonly number[]> {
    const { rows, labels, candidates } = data;
    const columns = rows[0]?.length ?? 0;
    const wasm = await lightgbm.loadLGB();
    const dataset = new lightgbm.Dataset(
      this.flatten(rows),
      rows.length,
      columns,
      PARAMETERS,
    );
    dataset.setLabel(Float32Array.from(labels));

    // The package has no call for query groups, which ranking needs.
    const name = new TextEncoder().encode('group\0');
    const field = wasm._malloc(name.length);
    wasm.HEAPU8.set(name, field);
    const size = wasm._malloc(4);
    wasm.setValue(size, rows.length, 'i32');
    const failed = wasm._wl_lgb_dataset_set_field(
      dataset.handle,
      field,
      size,
      1,
      INT32,
    );
    wasm._free(field);
    wasm._free(size);
    if (failed !== 0) {
      dataset.dispose();
      throw new Error(wasm.UTF8ToString(wasm._wl_lgb_get_last_error()));
    }

    const booster = new lightgbm.Booster(dataset.handle, PARAMETERS);
    this.grow(booster, ROUNDS);
    const scores = Array.from(
      booster.predict(this.flatten(candidates), candidates.length, columns),
    );
    booster.dispose();
    dataset.dispose();
    return scores;
  }

  /** Add a tree per round until none can improve the fit. */
  private grow(booster: { update(): boolean }, rounds: number): void {
    if (rounds > 0 && !booster.update()) {
      this.grow(booster, rounds - 1);
    }
  }

  /** The rows as one array, with a missing value as NaN. */
  private flatten(rows: readonly FeatureRow[]): Float32Array {
    return Float32Array.from(rows.flat(), (value) => value ?? Number.NaN);
  }
}
