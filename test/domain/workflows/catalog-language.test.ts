import { describe, expect, it } from '@jest/globals';

import { CatalogLanguage } from '@/domain/workflows/catalog-language';

describe('languageLabel', () => {
  it('maps known ISO codes to names', () => {
    expect(new CatalogLanguage().languageLabel('en')).toBe('English');
    expect(new CatalogLanguage().languageLabel('ja')).toBe('Japanese');
  });
  it('maps the "all" sentinel to "All"', () => {
    expect(new CatalogLanguage().languageLabel('all')).toBe('All');
  });
  it('maps the unknown-language sentinel "?" to "Unknown"', () => {
    expect(new CatalogLanguage().languageLabel('?')).toBe('Unknown');
  });
  it('upper-cases codes it does not recognise', () => {
    expect(new CatalogLanguage().languageLabel('xx')).toBe('XX');
  });
});
