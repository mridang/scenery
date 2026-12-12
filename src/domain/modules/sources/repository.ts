/**
 * @packageDocumentation
 *
 * Reads and writes the sources, page snapshots and fetch attempts.
 */

import { and, desc, eq } from 'drizzle-orm';

import { SOURCE_SLUGS } from './model';
import { fetchAttempts, pageSnapshots, sources } from './schema';
import type { SourceRow } from './model';
import type { Database } from '@/lib/cloudflare';

/**
 * Database access for the sources module: the registered sources, the
 * pages fetched from them and every fetch attempt. Keeps the service
 * unaware of the underlying schema.
 * @public
 */
export class SourcesRepository {
  /**
   * @param db - The D1 database holding sources, pages and attempts.
   */
  public constructor(private readonly db: Database) {}

  /**
   * Look up a registered source by its stable slug.
   * @param slug - The source slug (e.g. `scnsrc`).
   * @returns The row, or null if the slug is unknown.
   */
  public async findSource(slug: string): Promise<SourceRow | null> {
    // `slug` can be arbitrary query-string input, so an unknown one is answered without a query.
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
   * Compute the next attempt number for a (source, page) pair. Reads one row:
   * the newest attempt is the last entry of the (source, page, attempt) index.
   * @param sourceId - PK of the source row.
   * @param pageNumber - One-based page index.
   * @returns The attempt number to use for the next write.
   */
  public async nextAttemptNumber(
    sourceId: number,
    pageNumber: number,
  ): Promise<number> {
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
}
