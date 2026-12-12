import { describe, expect, it } from '@jest/globals';

import { listAnd, listOr } from '@/domain/format/list';

describe('lists', () => {
  it('joins with and / or in natural English', () => {
    expect(listAnd(['a', 'b', 'c'])).toBe('a, b, and c');
    expect(listOr(['METRIC', 'US', 'IMPERIAL'])).toBe(
      'METRIC, US, or IMPERIAL',
    );
    expect(listOr(['one'])).toBe('one');
  });
});
