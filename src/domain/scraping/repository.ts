import { and, desc, eq, sql } from 'drizzle-orm';

import { SOURCE_SLUGS } from '@/domain/scraping/sources/types';
import {
  fetchAttempts,
  movies,
  pageSnapshots,
  releases,
  sources,
} from '../db/schema';
import type { Database } from '@/domain/db/client';
import type { ExtractedRelease } from '@/domain/scraping/sources/types';

/**
 * Row shape for a registered source in the `sources` table.
 * @public
 */
export interface SourceRow {
  id: number;
  slug: string;
}

/**
 * Database access for the scraping pipeline. Every write the pipeline
 * makes — attempts, snapshots, releases, catalog-level movies — is
 * routed through this single class. Keeps the orchestrator unaware of
 * the underlying schema.
 * @public
 */
export class ScrapingRepository {
  public constructor(private readonly db: Database) {}

  /**
   * Look up a registered source by its stable slug.
   * @param slug - The source slug (e.g. `scnsrc`).
   * @returns The row, or null if the slug is unknown.
   */
  public async findSource(slug: string): Promise<SourceRow | null> {
    // `slug` is arbitrary input (e.g. a ?source= query param); an unknown
    // slug matches no source, so it is answered without a query.
    const known = SOURCE_SLUGS.find((candidate) => candidate === slug);
    if (known === undefined) {
      return null;
    }
    const row = await this.db
      .select({ id: sources.id, slug: sources.slug })
      .from(sources)
      .where(eq(sources.slug, known))
      .get();
    return row ?? null;
  }

  /**
   * Compute the next attempt number for a (source, page) pair.
   * @param sourceId - PK of the source row.
   * @param pageNumber - One-based page index.
   * @returns The attempt number to use for the next write.
   */
  public async nextAttemptNumber(
    sourceId: number,
    pageNumber: number,
  ): Promise<number> {
    // The newest attempt is the last entry of the (source, page, attempt)
    // index, so this reads one row however many attempts the page has.
    const row = await this.db
      .select({ n: fetchAttempts.attempt_number })
      .from(fetchAttempts)
      .where(
        and(
          eq(fetchAttempts.source_id, sourceId),
          eq(fetchAttempts.page_number, pageNumber),
        ),
      )
      .orderBy(desc(fetchAttempts.attempt_number))
      .limit(1)
      .get();
    return (row?.n ?? 0) + 1;
  }

  /** Record a failed attempt, including any partial body we received. */
  public async insertFailedAttempt(opts: {
    sourceId: number;
    pageNumber: number;
    pageUrl: string;
    attemptNumber: number;
    startedAt: string;
    finishedAt: string;
    httpStatus?: number;
    error?: string;
    responseBody?: string;
  }): Promise<void> {
    const write = this.db.insert(fetchAttempts).values({
      source_id: opts.sourceId,
      page_number: opts.pageNumber,
      page_url: opts.pageUrl,
      attempt_number: opts.attemptNumber,
      started_at: opts.startedAt,
      finished_at: opts.finishedAt,
      status: 'failed',
      http_status: opts.httpStatus ?? null,
      error: opts.error ?? null,
      response_body: opts.responseBody ?? null,
    });
    await write;
  }

  /** Persist a successful page snapshot and return its PK. */
  public async insertSnapshot(opts: {
    sourceId: number;
    pageNumber: number;
    pageUrl: string;
    fetchedAt: string;
    fetcherLabel: string;
    httpStatus?: number;
    html: string;
    byteSize: number;
    responseHeaders?: Record<string, string>;
  }): Promise<number> {
    const row = await this.db
      .insert(pageSnapshots)
      .values({
        source_id: opts.sourceId,
        page_number: opts.pageNumber,
        page_url: opts.pageUrl,
        fetched_at: opts.fetchedAt,
        fetcher: opts.fetcherLabel,
        http_status: opts.httpStatus ?? null,
        html: opts.html,
        byte_size: opts.byteSize,
        response_headers: opts.responseHeaders
          ? JSON.stringify(opts.responseHeaders)
          : null,
      })
      .returning({ id: pageSnapshots.id })
      .get();
    return row.id;
  }

  /** Record a successful attempt linked to a snapshot row. */
  public async insertSuccessfulAttempt(opts: {
    sourceId: number;
    pageNumber: number;
    pageUrl: string;
    attemptNumber: number;
    startedAt: string;
    finishedAt: string;
    httpStatus?: number;
    snapshotId: number;
  }): Promise<void> {
    const write = this.db.insert(fetchAttempts).values({
      source_id: opts.sourceId,
      page_number: opts.pageNumber,
      page_url: opts.pageUrl,
      attempt_number: opts.attemptNumber,
      started_at: opts.startedAt,
      finished_at: opts.finishedAt,
      status: 'success',
      http_status: opts.httpStatus ?? null,
      snapshot_id: opts.snapshotId,
    });
    await write;
  }

  /** Upsert one extracted release together with its parent movie row. */
  public async upsertRelease(
    sourceId: number,
    release: ExtractedRelease,
    now: string,
  ): Promise<void> {
    const upsertMovie = this.db
      .insert(movies)
      .values({
        imdb_id: release.imdbId,
        first_seen_at: now,
        last_seen_at: now,
      })
      .onConflictDoUpdate({
        target: movies.imdb_id,
        set: { last_seen_at: now },
      });

    const upsertReleaseRow = this.db
      .insert(releases)
      .values({
        source_id: sourceId,
        external_id: release.externalId,
        imdb_id: release.imdbId,
        title: release.title,
        url: release.url,
        posted_at: release.postedAt ?? null,
        posted_at_raw: release.postedAtRaw ?? null,
        categories: release.categories
          ? JSON.stringify(release.categories)
          : null,
        author: release.author ?? null,
        image_url: release.imageUrl ?? null,
        excerpt: release.excerpt ?? null,
        post_html: release.postHtml,
        first_seen_at: now,
        last_seen_at: now,
      })
      .onConflictDoUpdate({
        target: [releases.source_id, releases.external_id],
        set: {
          imdb_id: release.imdbId,
          title: release.title,
          url: release.url,
          posted_at: release.postedAt ?? null,
          posted_at_raw: release.postedAtRaw ?? null,
          categories: release.categories
            ? JSON.stringify(release.categories)
            : null,
          author: release.author ?? null,
          image_url: release.imageUrl ?? null,
          excerpt: release.excerpt ?? null,
          post_html: release.postHtml,
          last_seen_at: now,
        },
      });

    // Keep movies.newest_posted_at in step in the same batch. Recomputed from
    // the movie's own releases (a handful, through releases_imdb_idx) rather
    // than only raised, because a re-scrape can move posted_at back.
    const refreshNewest = this.db
      .update(movies)
      .set({
        newest_posted_at: sql`
          (SELECT MAX(COALESCE(${releases.posted_at}, ${releases.first_seen_at}))
                    FROM ${releases} WHERE ${releases.imdb_id} = ${release.imdbId})
        `,
      })
      .where(eq(movies.imdb_id, release.imdbId));

    await this.db.batch([upsertMovie, upsertReleaseRow, refreshNewest]);
  }
}
