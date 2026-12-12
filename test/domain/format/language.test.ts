import { describe, expect, it } from '@jest/globals';

import { languageName } from '@/domain/format/language';

describe('languageName', () => {
  it('names a language from its code', () => {
    expect(languageName('ja')).toBe('Japanese');
  });

  it('gives back a code that is not a language', () => {
    expect(languageName('?')).toBe('?');
  });
});
