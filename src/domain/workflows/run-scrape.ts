/**
 * @packageDocumentation
 *
 * The scrape step of a pipeline run: scrape the listing pages of each source
 * and record the releases they name. It changes the sources and movies modules
 * through ScrapeSources, one source after another.
 */

import { errorMessage } from '@/utils/log';
import { ScrapeSources } from './scrape-sources';
import type {
  OperationDeps,
  PipelineRunParameters,
} from './run-operation-types';

/**
 * Scrape the sources, one after another so one failing cannot lose the rest.
 * A source that throws is recorded under its slug as its error, and the next
 * source is scraped anyway.
 */
export class RunScrape {
  constructor(
    private readonly deps: Pick<OperationDeps, 'sources' | 'movies'>,
  ) {}

  /**
   * Scrape page 1 of each source, or pages 1 to `backfill_pages` when the run
   * backfills.
   *
   * @param parameters - the pipeline run's parameters, for the page count
   * @param slugs - the sources to scrape, in order
   * @returns each source's slug mapped to its page results, or to its error message
   */
  async run(
    parameters: PipelineRunParameters,
    slugs: readonly string[],
  ): Promise<Record<string, unknown>> {
    const { sources, movies } = this.deps;
    const pages =
      parameters.backfill_pages > 0
        ? Array.from(
            { length: parameters.backfill_pages },
            (_, index) => index + 1,
          )
        : [1];
    const entries = await slugs.reduce<Promise<(readonly [string, unknown])[]>>(
      async (accP, slug) => {
        const acc = await accP;
        try {
          const result = await new ScrapeSources(sources, movies).run({
            sourceSlug: slug,
            pageNumbers: pages,
          });
          return [...acc, [slug, result] as const];
        } catch (error) {
          return [...acc, [slug, { error: errorMessage(error) }] as const];
        }
      },
      Promise.resolve([]),
    );
    return Object.fromEntries(entries);
  }
}
