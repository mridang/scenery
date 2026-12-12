/**
 * @packageDocumentation
 *
 * Scrape listing pages from one source and record the films they name. It
 * changes two modules: the sources module keeps the page and the attempt, the
 * movies module keeps the releases.
 */

import type { MoviesService } from '@/domain/modules/movies';
import type { PageRunResult, SourcesService } from '@/domain/modules/sources';

/** What to scrape. */
export interface ScrapeRequest {
  /** Source slug to scrape. */
  readonly sourceSlug: string;
  /** Page numbers to scrape. Each is attempted independently. */
  readonly pageNumbers: readonly number[];
}

/**
 * The scrape workflow: fetch listing pages from one source and hand each
 * film they name to the movies module. Pages are attempted in order and one
 * page failing never stops the next; each page's outcome is returned.
 */
export class ScrapeSources {
  /**
   * @param sources - Fetches a page and records the attempt.
   * @param movies - Records each release the page lists.
   */
  constructor(
    private readonly sources: Pick<SourcesService, 'scrapePage'>,
    private readonly movies: Pick<MoviesService, 'recordRelease'>,
  ) {}

  /**
   * Scrape the pages asked for, in order, and record every release found.
   *
   * @param request - the source and the pages
   * @returns how each page went
   * @throws When the requested source slug isn't registered or isn't seeded
   */
  async run(request: ScrapeRequest): Promise<PageRunResult[]> {
    return request.pageNumbers.reduce<Promise<PageRunResult[]>>(
      async (acc, pageNumber) => {
        const done = await acc;
        const scraped = await this.sources.scrapePage(
          request.sourceSlug,
          pageNumber,
        );
        const now = new Date().toISOString();
        await scraped.releases.reduce<Promise<void>>(
          async (previous, release) => {
            await previous;
            await this.movies.recordRelease(scraped.sourceId, release, now);
          },
          Promise.resolve(),
        );
        return [...done, scraped.result];
      },
      Promise.resolve([]),
    );
  }
}
