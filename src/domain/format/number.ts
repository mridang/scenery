/**
 * @packageDocumentation
 *
 * Number helpers: counts with a plural noun, plain decimals for quantities,
 * ratings, file sizes and percentages. Every formatter is built once at module
 * load, because constructing an `Intl.NumberFormat` costs far more than calling
 * `format` on an existing one.
 */

import { LOCALE } from './locale';

/** Writes whole numbers with thousands separators: "1,234". */
const counts = new Intl.NumberFormat(LOCALE);

/** Chooses the singular or plural category for a count in English. */
const plurals = new Intl.PluralRules(LOCALE);

/**
 * A formatter that keeps at most `maxFractionDigits` decimal places, with no
 * thousands separators, so a quantity never gains a comma.
 */
const decimalFormat = (maxFractionDigits: number): Intl.NumberFormat =>
  new Intl.NumberFormat(LOCALE, {
    maximumFractionDigits: maxFractionDigits,
    useGrouping: false,
  });

/** Formatters built once for the precisions in common use (0 to 6 places). */
const COMMON_DECIMALS = Array.from({ length: 7 }, (_, places) =>
  decimalFormat(places),
);

/** A rating or score, always with one decimal place: "8.0", "7.4". */
const ratings = new Intl.NumberFormat(LOCALE, {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** A size in gigabytes, one decimal place at most: "1.5 GB". */
const gigabytes = new Intl.NumberFormat(LOCALE, {
  style: 'unit',
  unit: 'gigabyte',
  unitDisplay: 'short',
  maximumFractionDigits: 1,
});

/** A size in whole megabytes: "640 MB". */
const megabytes = new Intl.NumberFormat(LOCALE, {
  style: 'unit',
  unit: 'megabyte',
  unitDisplay: 'short',
  maximumFractionDigits: 0,
});

/** A share of a whole (0.25) as a percentage with no decimals. */
const percents = new Intl.NumberFormat(LOCALE, {
  style: 'percent',
  maximumFractionDigits: 0,
});

/**
 * A count with its noun in the right plural form: `countOf(1, 'recipe')` is
 * "1 recipe", `countOf(2, 'recipe')` is "2 recipes". Pass `many` for nouns that
 * don't just add an "s".
 */
export function countOf(n: number, one: string, many = `${one}s`): string {
  return `${counts.format(n)} ${plurals.select(n) === 'one' ? one : many}`;
}

/**
 * A plain decimal for a quantity: at most `maxFractionDigits` places, no
 * trailing zeros and no thousands separators ("0.5", "250", "1.25").
 */
export function formatQuantityNumber(
  value: number,
  maxFractionDigits = 2,
): string {
  const format =
    COMMON_DECIMALS[maxFractionDigits] ?? decimalFormat(maxFractionDigits);
  return format.format(value);
}

/** A rating or score with exactly one decimal place: "8.0". */
export function formatRating(value: number): string {
  return ratings.format(value);
}

/** A size in gigabytes, to one decimal place at most: "1.5 GB". */
export function formatGigabytes(gigabyteCount: number): string {
  return gigabytes.format(gigabyteCount);
}

/** A file size in bytes, in gigabytes from 1 GB up and megabytes below: "640 MB". */
export function formatSize(bytes: number): string {
  return bytes >= 1_000_000_000
    ? gigabytes.format(bytes / 1_000_000_000)
    : megabytes.format(bytes / 1_000_000);
}

/** A fraction as a whole-number percentage: `formatPercent(0.256)` is "26%". */
export function formatPercent(fraction: number): string {
  return percents.format(fraction);
}
