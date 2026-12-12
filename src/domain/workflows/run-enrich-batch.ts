/**
 * @packageDocumentation
 *
 * The enrich step of a pipeline run: fill in what TMDB and the people lookup
 * still owe for a small fixed batch. It changes the tmdb and people modules,
 * and makes sure the genres it needs exist.
 */

import { ReadPendingMovies } from './read-pending-movies';
import type { OperationDeps } from './run-operation-types';

/**
 * Enrich a small fixed batch: make sure the genres exist, enrich the pending
 * movies one at a time, backfill from the raw credits, enrich the pending
 * people one at a time, then recompute the talent scores. The caps of 12
 * movies and 12 people keep one Worker invocation comfortably under the
 * per-invocation subrequest limit, with no runtime budget bookkeeping. The
 * recurring enrichment is the scheduled EnrichWorkflow, not this batch.
 */
export class RunEnrichBatch {
  constructor(
    private readonly deps: Pick<
      OperationDeps,
      'db' | 'genres' | 'tmdb' | 'people'
    >,
  ) {}

  /**
   * Run the batch once. Each movie and person is enriched in order, one at a
   * time, to stay within the API's concurrency budget. A failure stops the
   * batch where it happened, so nothing after it runs.
   *
   * @returns how many movies and people were offered to enrichment, and the talent scores recomputed
   * @throws When a lookup fails; the operation is then logged as failed
   */
  async run(): Promise<{
    movies: number;
    people: number;
    talent_scored: number;
  }> {
    const { db, genres, tmdb, people } = this.deps;
    await genres.ensure();
    const movieIds = await new ReadPendingMovies(db).read(12);
    await movieIds.reduce<Promise<void>>(async (previous, imdbId) => {
      await previous;
      await tmdb.enrichMovie(imdbId);
    }, Promise.resolve());
    await tmdb.backfillFromRawCredits();
    const peopleIds = await people.listPendingIds(12);
    await peopleIds.reduce<Promise<void>>(async (previous, personId) => {
      await previous;
      await people.enrichOne(personId);
    }, Promise.resolve());
    return {
      movies: movieIds.length,
      people: peopleIds.length,
      talent_scored: await tmdb.recomputeTalentScores(),
    };
  }
}
