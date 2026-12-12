/**
 * @packageDocumentation
 *
 * Text helpers: alphabetical ordering, search folding, visible character counts
 * and truncation. They use `Intl` and grapheme segmentation, so accented letters
 * and emoji are handled the way a reader expects instead of by code units.
 */

import { LOCALE } from './locale';

/**
 * The collator behind {@link compareText}. Built once because constructing a
 * collator is costly.
 */
const collator = new Intl.Collator(LOCALE, {
  sensitivity: 'base',
  numeric: true,
});

/**
 * Compare two strings the way a person would alphabetise them: accents and case
 * are ignored, and runs of digits compare as numbers. Returns 0 for strings
 * that differ only by accent or case, so callers should break ties themselves.
 */
export function compareText(a: string, b: string): number {
  return collator.compare(a, b);
}

/**
 * Fold text for searching: lower case with accents removed, so "creme" finds
 * "Crème brûlée". `Intl` can compare whole strings but has no substring search,
 * so matching uses this folded form with `includes`.
 */
export function foldText(text: string): string {
  return text
    .normalize('NFD')
    .replaceAll(/\p{M}+/gu, '')
    .toLowerCase();
}

/** Splits text into words, so truncation can end on a whole word. */
const words = new Intl.Segmenter(LOCALE, { granularity: 'word' });

/** Splits text into the characters a person sees (grapheme clusters). */
const graphemes = new Intl.Segmenter(LOCALE, { granularity: 'grapheme' });

/** How many characters a person sees in `text`: "👨‍👩‍👧" is one, where `length` says eight. */
export function characterCount(text: string): number {
  return [...graphemes.segment(text)].length;
}

/**
 * Cut `text` to at most `limit` visible characters, ending on a whole word, and
 * add an ellipsis if anything was left off. Counts what a person sees, so an
 * emoji or an accented letter is never cut in half.
 */
export function truncate(text: string, limit: number): string {
  if (characterCount(text) <= limit) {
    return text;
  }
  const pieces = Array.from(words.segment(text), ({ segment }) => segment);
  const sizes = pieces.map((piece) => characterCount(piece));
  const over = sizes.findIndex(
    (_, index) =>
      sizes.slice(0, index + 1).reduce((sum, size) => sum + size, 0) > limit,
  );
  const kept = (over === -1 ? pieces : pieces.slice(0, over)).join('');
  return `${kept.trimEnd()}…`;
}
