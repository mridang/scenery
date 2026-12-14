/**
 * @packageDocumentation
 *
 * The omdb module's service: looks up OMDb ratings and hands them to the
 * ratings store.
 */

import { OmdbOutcome } from './model';
import type { OmdbStatus, OmdbSweepResult } from './model';
import type { OmdbApi, RatingsStore } from './ports';

/**
 * Fills in OMDb ratings for films that lack them. It runs one film at a time:
 * OMDb's free tier allows far more requests than the scrape needs, but the
 * upstream is slow, so parallelism would only spend subrequest budget.
 */
export class OmdbService {
  /**
   * @param client - Where OMDb's answers come from.
   * @param store - Which films wait for ratings and where answers are kept.
   */
  public constructor(
    private readonly client: OmdbApi,
    private readonly store: RatingsStore,
  ) {}

  /**
   * Looks up and stores the ratings for one film. The outcome is stored
   * whatever it is, so a caller only needs the status for its step result.
   * @param imdbId - The film's IMDb id.
   * @returns The status that was stored.
   */
  public async enrichOne(imdbId: string): Promise<OmdbStatus> {
    const result = OmdbOutcome.from(await this.client.fetchByImdb(imdbId));
    await this.store.persist(imdbId, result, new Date().toISOString());
    return result.status;
  }

  /**
   * Asks again for a film that was already looked up. Only an answer that
   * knows the film is stored.
   * @param imdbId - The film's IMDb id.
   * @returns Whether OMDb answered; "not found" counts as an answer.
   */
  public async refreshOne(imdbId: string): Promise<boolean> {
    const result = OmdbOutcome.from(await this.client.fetchByImdb(imdbId));
    if (result.status === 'found') {
      await this.store.merge(imdbId, result, new Date().toISOString());
    }
    return result.status !== 'error';
  }

  /**
   * Enriches up to `limit` films that are still waiting for ratings. The
   * one-shot backfill endpoint uses it with a large limit, and the per-film
   * workflow path with `limit: 1`.
   * @param limit - The most films to try.
   */
  public async sweepPending(limit: number): Promise<OmdbSweepResult> {
    const pending = await this.store.pending(limit);
    const statuses = await pending.reduce<Promise<readonly OmdbStatus[]>>(
      async (done, imdbId) => [...(await done), await this.enrichOne(imdbId)],
      Promise.resolve([]),
    );
    const count = (wanted: OmdbStatus): number =>
      statuses.filter((status) => status === wanted).length;
    const found = count('found');
    const notFound = count('not_found');
    const errored = statuses.length - found - notFound;
    return { scanned: pending.length, found, notFound, errored };
  }
}
