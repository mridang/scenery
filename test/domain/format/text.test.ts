import { describe, expect, it } from '@jest/globals';

import {
  characterCount,
  compareText,
  foldText,
  truncate,
} from '@/domain/format/text';

const TRUNCATED_FAMILY_EMOJI = /^ab( 👨‍👩‍👧)?…$/u;

describe('compareText', () => {
  it('alphabetises accented letters with their base letter', () => {
    expect(
      ['Eggs', 'Éclair', 'Zucchini', 'Apple'].toSorted(compareText),
    ).toEqual(['Apple', 'Éclair', 'Eggs', 'Zucchini']);
  });

  it('compares digit runs as numbers', () => {
    expect(['Recipe 10', 'Recipe 2', 'Recipe 1'].toSorted(compareText)).toEqual(
      ['Recipe 1', 'Recipe 2', 'Recipe 10'],
    );
  });

  it('treats case and accent differences as ties', () => {
    expect(compareText('apple', 'Apple')).toBe(0);
    expect(compareText('creme', 'Crème')).toBe(0);
  });
});

describe('foldText', () => {
  it('removes accents and case', () => {
    expect(foldText('Crème Brûlée')).toBe('creme brulee');
    expect(foldText('Albóndigas')).toBe('albondigas');
  });

  it('lets a plain search find an accented title', () => {
    expect(foldText('Crème brûlée').includes(foldText('CREME'))).toBe(true);
  });
});

describe('truncate', () => {
  it('leaves short text alone', () => {
    expect(truncate('short text', 20)).toBe('short text');
  });

  it('ends on a whole word and adds an ellipsis', () => {
    expect(truncate('the quick brown fox', 12)).toBe('the quick…');
  });

  it('never cuts an emoji in half', () => {
    expect(truncate('ab 👨‍👩‍👧👨‍👩‍👧 cd', 4)).toMatch(TRUNCATED_FAMILY_EMOJI);
    expect(characterCount('👨‍👩‍👧')).toBe(1);
  });
});
