/**
 * @packageDocumentation
 *
 * The rules of the torrents module: walk a film through a provider chain and
 * keep what it answered.
 */

import { TorrentLookupManager } from './lookup';
import type { TorrentRepository } from './repository';
import type {
  LookupStatus,
  ResolvedLookup,
  TorrentProvider,
  TorrentRunResult,
} from './model';

/** What a run is asked to do. @public */
export interface LookupRun {
  /** The films to look up, in order. */
  readonly imdbIds: readonly string[];
  /** The providers to ask, in order. */
  readonly providers: readonly TorrentProvider[];
  /** How many candidates were asked for; filling it means more may remain. */
  readonly limit: number;
  /** How many films were held back as too fresh. */
  readonly skippedTooFresh: number;
}

/** Torrent lookups and what they stored. @public */
export class TorrentsService {
  public constructor(private readonly repo: TorrentRepository) {}

  /**
   * Look up and persist torrents for ONE film via the provider chain. One
   * step's worth of work (a handful of subrequests at most).
   * @returns The provider that answered and the lookup status.
   */
  public async lookupOne(
    imdbId: string,
    providers: readonly TorrentProvider[],
  ): Promise<{ readonly provider: string; readonly status: LookupStatus }> {
    const manager = new TorrentLookupManager(providers);
    const resolved = await manager.lookup(imdbId);
    await this.repo.persist(imdbId, resolved);
    return { provider: resolved.provider, status: resolved.result.status };
  }

  /**
   * Walk the films given (each lookup is one or more provider subrequests),
   * persist the results and summarise. The caller sizes the list to stay
   * under the platform's subrequest cap.
   */
  public async lookupMany(run: LookupRun): Promise<TorrentRunResult> {
    const manager = new TorrentLookupManager(run.providers);
    // Sequential awaited IO: each lookup + persist runs in order (subrequest
    // budget), accumulating the resolved outcomes immutably.
    const resolvedList = await run.imdbIds.reduce<
      Promise<readonly ResolvedLookup[]>
    >(async (accP, imdbId) => {
      const acc = await accP;
      const resolved = await manager.lookup(imdbId);
      await this.repo.persist(imdbId, resolved);
      return [...acc, resolved];
    }, Promise.resolve([]));

    const countOf = (status: LookupStatus): number =>
      resolvedList.filter((resolved) => resolved.result.status === status)
        .length;
    const byProvider = Object.fromEntries(
      Object.entries(
        Object.groupBy(resolvedList, (resolved) => resolved.provider),
      ).map(([provider, group]) => [provider, group.length]),
    );

    return {
      scanned: run.imdbIds.length,
      success: countOf('success'),
      empty: countOf('empty'),
      errors: countOf('error'),
      totalStored: await this.repo.totalStored(),
      skippedTooFresh: run.skippedTooFresh,
      byProvider,
      // If we filled the candidate page, assume more remain for the next step.
      exhausted: run.imdbIds.length >= run.limit,
    };
  }
}
