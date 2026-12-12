/**
 * @packageDocumentation
 *
 * The two locales the formatting helpers use, kept in one module so that
 * changing the locale is a single edit.
 */

/**
 * The locale used for all formatting. The interface text around these values is
 * English, so mixing in the visitor's locale would produce half-translated
 * sentences, and a fixed locale keeps server and browser output identical (no
 * hydration mismatches, stable API messages). Changing this is the single
 * switch if the app is ever translated.
 */
export const LOCALE = 'en';

/**
 * The locale for dates and times: English with the day before the month ("1
 * November 2026"), the order the interface already uses. It is separate from
 * {@link LOCALE} only for that reason.
 */
export const DATE_LOCALE = 'en-GB';
