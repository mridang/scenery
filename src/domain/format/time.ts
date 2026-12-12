/**
 * @packageDocumentation
 *
 * Time helpers: relative ages ("3 days ago"), clock hours, days, timestamps and
 * durations. Dates and hours are read in UTC, so a value shows the same time and
 * day in every time zone, whatever the server or the visitor's browser uses.
 */

import { DATE_LOCALE, LOCALE } from './locale';

/** Says a gap in time in words ("yesterday", "in 2 hours"). */
const relative = new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto' });

/** Seconds in each unit, largest first, for choosing how to say an age. */
const UNITS: readonly (readonly [Intl.RelativeTimeFormatUnit, number])[] = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['week', 7 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
];

/** Writes an hour of the day (0 to 23) as a clock time: "07:00". */
const hours = new Intl.DateTimeFormat(LOCALE, {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'UTC',
});

/** Writes a day in full, day before month: "1 November 2026". */
const day = new Intl.DateTimeFormat(DATE_LOCALE, {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

/** Writes a moment as a short date and time in UTC: "1 Nov 2026, 10:00". */
const timestamp = new Intl.DateTimeFormat(DATE_LOCALE, {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'UTC',
});

/** Writes a length of time in compact prose: "1h 30m". */
const durations = new Intl.DurationFormat(LOCALE, { style: 'narrow' });

/**
 * How long ago (or from now) a moment is, in words: "yesterday", "3 days ago",
 * "in 2 hours". Anything within a minute is "now".
 */
export function relativeTime(
  when: Date | string,
  now: Date = new Date(),
): string {
  const seconds = (new Date(when).getTime() - now.getTime()) / 1000;
  const magnitude = Math.abs(seconds);
  const largest = UNITS.find(([, size]) => magnitude >= size);
  return largest
    ? relative.format(Math.round(seconds / largest[1]), largest[0])
    : relative.format(0, 'second');
}

/** An hour of the day (0 to 23) as a 24-hour clock time: `formatHour(7)` is "07:00". */
export function formatHour(hour: number): string {
  return hours.format(Date.UTC(1970, 0, 1, hour));
}

/**
 * A day written out in full, in UTC so it reads the same in every time zone:
 * `formatDay('2026-11-01')` is "1 November 2026". Takes an ISO date, an ISO
 * timestamp, a number of milliseconds or a `Date`. A bare ISO date is pinned to
 * midnight UTC, because `new Date` would otherwise read it as local time.
 */
export function formatDay(when: Date | string | number): string {
  const date =
    typeof when === 'string' && when.length === 10 ? `${when}T00:00:00Z` : when;
  return day.format(new Date(date));
}

/** A moment as a short date and time in UTC: "1 Nov 2026, 10:00". */
export function formatTimestamp(when: Date | string | number): string {
  return timestamp.format(new Date(when));
}

/**
 * A length of time in prose, from its parts: `formatDuration({ hours: 1,
 * minutes: 30 })` is "1h 30m".
 */
export function formatDuration(
  parts: Partial<Record<Intl.DurationFormatUnit, number>>,
): string {
  return durations.format(parts);
}
