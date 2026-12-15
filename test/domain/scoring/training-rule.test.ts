/**
 * @packageDocumentation
 *
 * Tests for `training-rule`.
 */

import { describe, expect, it } from '@jest/globals';

import { TrainingRule } from '@/domain/scoring';

const labels = (wanted: number, others: number): number[] => [
  ...Array.from({ length: wanted }, () => 2),
  ...Array.from({ length: others }, () => 0),
];

describe('TrainingRule', () => {
  it.each([
    [5, 15, true],
    [15, 5, true],
    [5, 14, false],
    [4, 40, false],
    [40, 4, false],
  ])('with %i wanted and %i others: %s', (wanted, others, allowed) => {
    expect(new TrainingRule().allows(labels(wanted, others))).toBe(allowed);
  });
});
