/**
 * @packageDocumentation
 *
 * The rules of the torrents module: walk a film through a provider chain, pick
 * the answer worth keeping and store it.
 */

import type { TorrentRepository } from './repository';
import type {
  LookupResult,
  LookupStatus,
  ResolvedLookup,
  TorrentRunResult,
} from './model';
import type { TorrentProvider } from './ports';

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

/**
 * Looks films up on the torrent providers and stores what they answered. It
 * exists so callers deal in films and provider lists, and never in the order
 * in which providers are tried or in how an answer is chosen.
 * @public
 */
export class TorrentsService {
  /** @param repo - Where lookups and torrents are stored. */
  public constructor(private readonly repo: TorrentRepository) {}

  /**
   * Ask every provider, in order, about one film and choose the answer to
   * keep: the first success, else the first empty answer, else the last
   * error. A provider that throws counts as a failed attempt and the walk
   * goes on.
   * @param imdbId - The film's IMDb id.
   * @param providers - The providers to ask, in priority order.
   * @returns The chosen answer with the log of every attempt.
   * @throws When `providers` is empty, because there would be nothing to ask.
   */
  public async resolve(
    imdbId: string,
    providers: readonly TorrentProvider[],
  ): Promise<ResolvedLookup> {
    if (providers.length === 0) {
      throw new Error('a torrent lookup needs at least one provider');
    }
    const outcomes = await providers.reduce<
      Promise<
        readonly {
          readonly provider: TorrentProvider['name'];
          readonly result: LookupResult;
        }[]
      >
    >(async (accP, provider) => {
      const acc = await accP;
      const result = await provider
        .search(imdbId)
        .catch((error: unknown): LookupResult => ({
          status: 'error',
          torrents: [],
          rawResponse: '',
          error: error instanceof Error ? error.message : String(error),
        }));
      return [...acc, { provider: provider.name, result }];
    }, Promise.resolve([]));

    const attempted = outcomes.map(({ provider, result }) => ({
      provider,
      status: result.status,
      error: result.error,
    }));

    const chosen =
      outcomes.find(({ result }) => result.status === 'success') ??
      outcomes.find(({ result }) => result.status === 'empty') ??
      outcomes.findLast(({ result }) => result.status === 'error');
    if (chosen === undefined) {
      throw new Error('no provider outcome to resolve');
    }
    return { ...chosen, attempted };
  }

  /**
   * Look up and store the torrents of one film. This is one step's worth of
   * work, a handful of subrequests at most.
   * @param imdbId - The film's IMDb id.
   * @param providers - The providers to ask, in priority order.
   * @returns The provider that answered and how the lookup ended.
   */
  public async lookupOne(
    imdbId: string,
    providers: readonly TorrentProvider[],
  ): Promise<{ readonly provider: string; readonly status: LookupStatus }> {
    const resolved = await this.resolve(imdbId, providers);
    await this.repo.persist(imdbId, resolved);
    return { provider: resolved.provider, status: resolved.result.status };
  }

  /**
   * Look up the given films one after another, store each answer and
   * summarise the run. The caller sizes the list so the run stays under the
   * platform's subrequest cap.
   * @param run - The films, providers and bookkeeping for this run.
   * @returns Counts by outcome and provider, and whether more films may remain.
   * @throws When the run has no providers.
   */
  public async lookupMany(run: LookupRun): Promise<TorrentRunResult> {
    if (run.providers.length === 0) {
      throw new Error('a torrent lookup needs at least one provider');
    }
    const resolvedList = await run.imdbIds.reduce<
      Promise<readonly ResolvedLookup[]>
    >(async (accP, imdbId) => {
      const acc = await accP;
      const resolved = await this.resolve(imdbId, run.providers);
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
      exhausted: run.imdbIds.length >= run.limit,
    };
  }
}
