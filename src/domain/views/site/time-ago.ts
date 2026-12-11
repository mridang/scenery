/**
 * @packageDocumentation
 *
 * The relative-time label the site's header and footer show.
 */

import { relativeTime } from '@/domain/format';

/** "3 hours ago" style label (`never` when missing/unparseable). */
export function timeAgo(at: string | null, nowMs: number): string {
  const parsed = at ? Date.parse(at) : Number.NaN;
  return Number.isFinite(parsed)
    ? relativeTime(new Date(parsed), new Date(nowMs))
    : 'never';
}
