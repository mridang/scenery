/**
 * @packageDocumentation
 *
 * Scrapes one listing page of a source and records the attempt.
 */

import type { ScrapedPage } from './model';
import type { Source } from './ports';
import type { SourcesRepository } from './repository';

/**
 * Drives a {@link Source} adapter and records what it fetched. The releases a
 * page held are handed back to the caller, because films are another module's
 * business. One instance handles many runs: there is no per-call state.
 * @public
 */
export class SourcesService {
  /**
   * @param repo - Where pages and fetch attempts are recorded.
   * @param sources - The scrape adapters, keyed by source slug.
   */
  public constructor(
    private readonly repo: SourcesRepository,
    private readonly sources: Readonly<Record<string, Source>>,
  ) {}

  /** The slugs of the registered sources. */
  public slugs(): readonly string[] {
    return Object.keys(this.sources);
  }

  /**
   * Scrape one listing page from one source: fetch it and write the snapshot
   * and the attempt.
   * @throws When the requested source slug isn't registered or isn't seeded.
   */
  public async scrapePage(
    sourceSlug: string,
    pageNumber: number,
  ): Promise<ScrapedPage> {
    const source = this.sources[sourceSlug];
    if (!source) {
      throw new Error(`unknown source: ${sourceSlug}`);
    }
    const sourceRow = await this.repo.findSource(source.slug);
    if (!sourceRow) {
      throw new Error(`source ${source.slug} not in db; run migrations`);
    }
    const sourceId = sourceRow.id;
    const pageUrl = source.pageUrl(pageNumber);
    const attemptNumber = await this.repo.nextAttemptNumber(
      sourceId,
      pageNumber,
    );
    const startedAt = new Date().toISOString();
    const result = await source.fetchPage(pageNumber);
    const finishedAt = new Date().toISOString();

    if (!result.ok) {
      await this.repo.insertFailedAttempt({
        sourceId,
        pageNumber,
        pageUrl,
        attemptNumber,
        startedAt,
        finishedAt,
        httpStatus: result.httpStatus,
        error: result.error,
        responseBody: result.html,
      });
      return {
        sourceId,
        releases: [],
        result: {
          pageNumber,
          attemptNumber,
          status: 'failed',
          httpStatus: result.httpStatus,
          error: result.error,
        },
      };
    }

    const html = result.html ?? '';
    const snapshotId = await this.repo.insertSnapshot({
      sourceId,
      pageNumber,
      pageUrl,
      fetchedAt: finishedAt,
      fetcherLabel: source.fetcherLabel,
      httpStatus: result.httpStatus,
      html,
      byteSize: result.byteSize,
      responseHeaders: result.responseHeaders,
    });
    await this.repo.insertSuccessfulAttempt({
      sourceId,
      pageNumber,
      pageUrl,
      attemptNumber,
      startedAt,
      finishedAt,
      httpStatus: result.httpStatus,
      snapshotId,
    });

    const releases = source.extract(html);
    return {
      sourceId,
      releases,
      result: {
        pageNumber,
        attemptNumber,
        status: 'success',
        httpStatus: result.httpStatus,
        releasesUpserted: releases.length,
        snapshotId,
      },
    };
  }
}
