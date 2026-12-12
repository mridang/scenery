/**
 * @packageDocumentation
 *
 * What the sources module knows: the registered source slugs, how a page
 * fetch ended, and the releases a listing page holds.
 */

/** Registered scrape sources (one provider class per slug). @public */
export const SOURCE_SLUGS = ['scnsrc', 'ddlvalley'] as const;
/** One of {@link SOURCE_SLUGS}. */
export type SourceSlug = (typeof SOURCE_SLUGS)[number];

/** Outcome of a single page fetch attempt. */
export const FETCH_STATUSES = ['success', 'failed'] as const;
/** One of {@link FETCH_STATUSES}. */
export type FetchStatus = (typeof FETCH_STATUSES)[number];

/**
 * Outcome of fetching one listing page from a release source.
 * @public
 */
export interface FetchResult {
  /** True only if the fetch returned a usable HTML body. */
  readonly ok: boolean;
  /** Upstream HTTP status code, when available. */
  readonly httpStatus?: number;
  /** Raw HTML response body. Present on success; sometimes present on failure. */
  readonly html?: string;
  /** Response headers we want to keep, as a flat map. */
  readonly responseHeaders?: Readonly<Record<string, string>>;
  /** Human-readable error message if {@link ok} is false. */
  readonly error?: string;
  /** Byte size of {@link html}, useful for snapshot accounting. */
  readonly byteSize: number;
}

/**
 * One movie release extracted from a source's listing page. Shape is
 * deliberately source-agnostic so the orchestrator can persist anything.
 * @public
 */
export interface ExtractedRelease {
  /** The source's own identifier for this post (e.g. WordPress post-id). */
  readonly externalId: string;
  /** IMDb id, including the `tt` prefix. Required for catalog dedup. */
  readonly imdbId: string;
  /** Release title as written by the source. */
  readonly title: string;
  /** Permalink to the post on the source's site. */
  readonly url: string;
  /** Raw date string as scraped (e.g. "Jun 5th, 2026, at 5:25 am"). */
  readonly postedAtRaw?: string;
  /** ISO-8601 timestamp parsed from {@link postedAtRaw} if possible. */
  readonly postedAt?: string;
  /** Category tags from the post (e.g. ["HD","Movies"]). */
  readonly categories?: readonly string[];
  /** Display name of the author, if exposed. */
  readonly author?: string;
  /** First image URL associated with the post. */
  readonly imageUrl?: string;
  /** Cleaned-up text blurb from the post, if available. */
  readonly excerpt?: string;
  /** The post's HTML chunk verbatim — kept so we can re-parse later. */
  readonly postHtml: string;
}

/**
 * Result of attempting to scrape a single listing page.
 * @public
 */
export interface PageRunResult {
  /** One-based page index that was attempted. */
  pageNumber: number;
  /** Monotonic attempt counter per (source, page). First attempt = 1. */
  attemptNumber: number;
  /** Overall outcome. */
  status: FetchStatus;
  /** Upstream HTTP status code when available. */
  httpStatus?: number;
  /** Human-readable error message on failure. */
  error?: string;
  /** Number of releases upserted on success. */
  releasesUpserted?: number;
  /** PK of the page_snapshots row written on success. */
  snapshotId?: number;
}

/** Row shape for a registered source in the `sources` table. @public */
export interface SourceRow {
  readonly id: number;
  readonly slug: string;
}

/** What scraping one listing page produced. @public */
export interface ScrapedPage {
  /** How the attempt went, as stored. */
  readonly result: PageRunResult;
  /** PK of the source row the page belongs to. */
  readonly sourceId: number;
  /** The releases the page held, in order. */
  readonly releases: readonly ExtractedRelease[];
}
