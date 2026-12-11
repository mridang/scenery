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
 * Scrape the pages asked for, in order, and record every release found.
 *
 * @param sources - the sources module's service
 * @param movies - the movies module's service
 * @param request - the source and the pages
 * @returns how each page went
 * @throws When the requested source slug isn't registered or isn't seeded
 */
export async function scrapeSources(
  sources: Pick<SourcesService, 'scrapePage'>,
  movies: Pick<MoviesService, 'recordRelease'>,
  request: ScrapeRequest,
): Promise<PageRunResult[]> {
  return request.pageNumbers.reduce<Promise<PageRunResult[]>>(
    async (acc, pageNumber) => {
      const done = await acc;
      const scraped = await sources.scrapePage(request.sourceSlug, pageNumber);
      const now = new Date().toISOString();
      // eslint-disable-next-line functional/no-loop-statements -- releases are recorded one at a time, in order
      for (const release of scraped.releases) {
        await movies.recordRelease(scraped.sourceId, release, now);
      }
      return [...done, scraped.result];
    },
    Promise.resolve([]),
  );
}
