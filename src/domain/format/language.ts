/**
 * @packageDocumentation
 *
 * Language helpers: turn a language code into the language's name in English,
 * for labels such as a film's original language.
 */

import { LOCALE } from './locale';

/** Looks up language names in English. Built once because it is costly to construct. */
const languages = new Intl.DisplayNames(LOCALE, { type: 'language' });

/**
 * The name of a language from its code: `languageName('ja')` is "Japanese". A
 * code that is not a language tag (such as "?") comes back unchanged, so a bad
 * code shows up as itself instead of breaking the page.
 */
export function languageName(code: string): string {
  try {
    return languages.of(code) ?? code;
  } catch {
    return code;
  }
}
