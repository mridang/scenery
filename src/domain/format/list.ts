/**
 * @packageDocumentation
 *
 * List helpers that join items into a sentence fragment the way English reads
 * ("a, b, and c"), using `Intl.ListFormat` so the serial comma and the
 * conjunction follow the locale rather than a hand-written rule.
 */

import { LOCALE } from './locale';

/** Joins items with "and". Built once and reused for every call. */
const andList = new Intl.ListFormat(LOCALE, {
  style: 'long',
  type: 'conjunction',
});

/** Joins items with "or". Built once and reused for every call. */
const orList = new Intl.ListFormat(LOCALE, {
  style: 'long',
  type: 'disjunction',
});

/** "a, b, and c". An empty list gives an empty string. */
export function listAnd(items: readonly string[]): string {
  return andList.format(items);
}

/** "a, b, or c". An empty list gives an empty string. */
export function listOr(items: readonly string[]): string {
  return orList.format(items);
}
