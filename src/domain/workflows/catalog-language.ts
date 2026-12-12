/**
 * @packageDocumentation
 *
 * Turns a catalog language code into the label people see in the language filter.
 */

import { languageName } from '@/domain/format';

/**
 * Names languages for the catalog filter, so the list shows "French" and
 * not `fr` while the URL keeps the stable code.
 */
export class CatalogLanguage {
  /**
   * Human-readable name for a language code. `'all'` is the cross-language
   * sentinel; `'?'` is the unknown language; a code `Intl.DisplayNames` cannot name falls back to its upper-cased form.
   */
  languageLabel(code: string): string {
    if (code === 'all') {
      return 'All';
    }
    if (code === '?') {
      return 'Unknown';
    }
    const name = languageName(code);
    return name === code ? code.toUpperCase() : name;
  }
}
