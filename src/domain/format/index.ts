/**
 * @packageDocumentation
 *
 * Locale-aware formatting for the whole app, built on the standard `Intl` APIs
 * so ordering, counts, dates, sizes and lists are right for real-world text
 * ("Éclair" sorts with E, "1 recipe" vs "2 recipes", "3 days ago") instead of
 * relying on code-unit comparisons and hand-rolled plural checks.
 *
 * Everything uses one fixed locale, English (set in `locale.ts`), so server and
 * browser output match. The helpers are grouped by subject in sibling files:
 * `text`, `number`, `time`, `list` and `language`. Import from this barrel.
 *
 * @example
 * ```ts
 * import { countOf, formatSize, relativeTime } from '@/domain/format';
 *
 * countOf(2, 'recipe'); // "2 recipes"
 * formatSize(1_500_000_000); // "1.5 GB"
 * relativeTime('2026-10-17T12:00:00Z', new Date('2026-10-18T12:00:00Z')); // "yesterday"
 * ```
 */

export { characterCount, compareText, foldText, truncate } from './text';
export {
  countOf,
  formatGigabytes,
  formatPercent,
  formatQuantityNumber,
  formatRating,
  formatSize,
} from './number';
export {
  formatDay,
  formatDuration,
  formatHour,
  formatTimestamp,
  relativeTime,
} from './time';
export { listAnd, listOr } from './list';
export { languageName } from './language';
