/**
 * @packageDocumentation
 *
 * What the sources module needs from outside: a release source that can say
 * where its pages are, fetch one and read releases out of it.
 */

import type { ExtractedRelease, FetchResult, SourceSlug } from './model';

/**
 * Abstract contract every release source implements. Provider-specific
 * details (HTML structure, URL pattern, anti-bot strategy) live behind
 * this interface; orchestration only sees the methods below.
 * @public
 */
export interface Source {
  /** Short identifier, persisted in the `sources` table (e.g. `scnsrc`). */
  readonly slug: SourceSlug;
  /** Canonical entry URL — typically the first listing page. */
  readonly baseUrl: string;
  /** Label persisted on each snapshot row to identify the fetch path used. */
  readonly fetcherLabel: string;

  /**
   * Compute the URL for a given page in the listing.
   * @param pageNumber - One-based page index.
   * @returns Absolute URL string.
   */
  pageUrl(pageNumber: number): string;

  /**
   * Retrieve a listing page's HTML.
   * @param pageNumber - One-based page index.
   * @returns A {@link FetchResult} containing the HTML when successful.
   */
  fetchPage(pageNumber: number): Promise<FetchResult>;

  /**
   * Parse one listing page's HTML into structured releases.
   * @param html - The HTML returned by {@link fetchPage}.
   * @returns Zero or more releases extracted from the page.
   */
  extract(html: string): ExtractedRelease[];
}
