import { describe, expect, it } from '@jest/globals';

import { timeAgo } from '@/domain/views/site/time-ago';

const NOW = Date.parse('2026-06-10T12:00:00Z');

describe('timeAgo', () => {
  it('says never for a missing or unreadable time', () => {
    expect(timeAgo(null, NOW)).toBe('never');
    expect(timeAgo('not a date', NOW)).toBe('never');
  });

  it('says how long ago a time was', () => {
    expect(timeAgo('2026-06-10T09:00:00Z', NOW)).toBe('3 hours ago');
  });
});
