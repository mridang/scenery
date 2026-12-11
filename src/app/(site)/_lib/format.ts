/**
 * Pure presentation formatters for the home page. Not components — just
 * string/number helpers, colocated with the page that uses them.
 */

import { formatDuration } from '@/domain/format';

/** Minutes → `1h 30m` / `45m`. Null for missing/zero runtimes. */
export function formatRuntime(min: number | null): string | null {
  if (!min) {
    return null;
  }
  return formatDuration({ hours: Math.floor(min / 60), minutes: min % 60 });
}

/** Build a `?key=value` query string, dropping empty values. */
export function buildQuery(params: Record<string, string>): string {
  const usp = new URLSearchParams(
    Object.entries(params).filter(([, value]) => Boolean(value)),
  );
  const query = usp.toString();
  return query ? `?${query}` : '';
}
