/**
 * @packageDocumentation
 *
 * Tests for `lambdamart`.
 */

import { describe, expect, it } from '@jest/globals';

import { LambdaMartRanker } from '@/lib/ranking/lambdamart';

/** Rows whose first column says how much each is wanted. */
const rows = Array.from({ length: 60 }, (_, index) => [
  index % 3,
  (index * 7) % 5,
]);
const labels = rows.map((row) => row[0]!);

describe('LambdaMartRanker', () => {
  it('ranks what was wanted above what was not', async () => {
    const [low, high] = await new LambdaMartRanker().rank({
      rows,
      labels,
      candidates: [
        [0, 1],
        [2, 1],
      ],
    });

    expect(high!).toBeGreaterThan(low!);
  });

  it('scores a row with missing values', async () => {
    const scores = await new LambdaMartRanker().rank({
      rows,
      labels,
      candidates: [[null, null]],
    });

    expect(Number.isFinite(scores[0])).toBe(true);
  });

  it('gives the same scores for the same data', async () => {
    const data = { rows, labels, candidates: rows };

    expect(await new LambdaMartRanker().rank(data)).toEqual(
      await new LambdaMartRanker().rank(data),
    );
  });
});
