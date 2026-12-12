import { describe, expect, it } from '@jest/globals';

import {
  formatDay,
  formatDuration,
  formatHour,
  formatTimestamp,
  relativeTime,
} from '@/domain/format/time';

describe('relativeTime', () => {
  const now = new Date('2026-10-18T12:00:00Z');
  const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();

  it('says "now" within a minute', () => {
    expect(relativeTime(ago(20_000), now)).toBe('now');
  });

  it('picks a sensible unit', () => {
    expect(relativeTime(ago(5 * 60_000), now)).toBe('5 minutes ago');
    expect(relativeTime(ago(3 * 3_600_000), now)).toBe('3 hours ago');
    expect(relativeTime(ago(24 * 3_600_000), now)).toBe('yesterday');
    expect(relativeTime(ago(3 * 86_400_000), now)).toBe('3 days ago');
    expect(relativeTime(ago(14 * 86_400_000), now)).toBe('2 weeks ago');
    expect(relativeTime(ago(400 * 86_400_000), now)).toBe('last year');
  });

  it('handles the future too', () => {
    expect(relativeTime(new Date(now.getTime() + 2 * 3_600_000), now)).toBe(
      'in 2 hours',
    );
  });
});

describe('formatHour', () => {
  it('writes an hour as a 24-hour clock time', () => {
    expect(formatHour(0)).toBe('00:00');
    expect(formatHour(7)).toBe('07:00');
    expect(formatHour(23)).toBe('23:00');
  });
});

describe('formatDay', () => {
  it('writes a day in full, day before month', () => {
    expect(formatDay('2026-11-01')).toBe('1 November 2026');
  });

  it('reads the same in every time zone', () => {
    expect(formatDay('2026-11-01T23:30:00Z')).toBe('1 November 2026');
  });
});

describe('formatTimestamp', () => {
  it('writes a short date and time in UTC', () => {
    expect(formatTimestamp('2026-11-01T10:05:00Z')).toBe('1 Nov 2026, 10:05');
  });
});

describe('formatDuration', () => {
  it('writes the parts in prose', () => {
    expect(formatDuration({ hours: 1, minutes: 30 })).toBe('1h 30m');
    expect(formatDuration({ minutes: 45 })).toBe('45m');
  });
});
