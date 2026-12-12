import { describe, expect, it } from '@jest/globals';

import {
  countOf,
  formatGigabytes,
  formatPercent,
  formatQuantityNumber,
  formatRating,
  formatSize,
} from '@/domain/format/number';

describe('countOf', () => {
  it('uses the singular for one and the plural otherwise', () => {
    expect(countOf(1, 'recipe')).toBe('1 recipe');
    expect(countOf(0, 'recipe')).toBe('0 recipes');
    expect(countOf(2, 'recipe')).toBe('2 recipes');
  });

  it('accepts an irregular plural and groups large numbers', () => {
    expect(countOf(2, 'cherry', 'cherries')).toBe('2 cherries');
    expect(countOf(1234, 'recipe')).toBe('1,234 recipes');
  });
});

describe('formatQuantityNumber', () => {
  it('drops trailing zeros and never groups digits', () => {
    expect(formatQuantityNumber(0.5)).toBe('0.5');
    expect(formatQuantityNumber(250)).toBe('250');
    expect(formatQuantityNumber(1500)).toBe('1500');
    expect(formatQuantityNumber(1.256)).toBe('1.26');
  });

  it('honours the requested precision', () => {
    expect(formatQuantityNumber(1.256, 1)).toBe('1.3');
  });
});

describe('formatRating', () => {
  it('always keeps one decimal place', () => {
    expect(formatRating(8)).toBe('8.0');
    expect(formatRating(7.449)).toBe('7.4');
  });
});

describe('formatGigabytes', () => {
  it('keeps at most one decimal place and the unit', () => {
    expect(formatGigabytes(1.54)).toBe('1.5 GB');
    expect(formatGigabytes(412)).toBe('412 GB');
  });
});

describe('formatSize', () => {
  it('uses gigabytes from 1 GB up', () => {
    expect(formatSize(1_500_000_000)).toBe('1.5 GB');
  });

  it('uses whole megabytes below 1 GB', () => {
    expect(formatSize(640_400_000)).toBe('640 MB');
  });
});

describe('formatPercent', () => {
  it('rounds a fraction to a whole percentage', () => {
    expect(formatPercent(0.256)).toBe('26%');
  });
});
