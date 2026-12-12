/**
 * @packageDocumentation
 *
 * The torrents step of a pipeline run: look up torrents for the films that are
 * due one, with the providers the operator named. It reads the candidates
 * through the ReadTorrentCandidates read model and changes only the torrents
 * module.
 */

import { ReadTorrentCandidates } from './read-torrent-candidates';
import type {
  OperationDeps,
  PipelineRunParameters,
} from './run-operation-types';

/**
 * Look up torrents for the films that are due a lookup. The lookup itself, and
 * the record of what it stored, belong to the torrents module.
 */
export class RunFindTorrents {
  constructor(
    private readonly deps: Pick<
      OperationDeps,
      'db' | 'torrents' | 'torrentProviders'
    >,
  ) {}

  /**
   * Look up at most `limit` films, each with the providers the operator asked
   * for, or the defaults when none were named.
   *
   * @param parameters - the pipeline run's parameters, for the provider names
   * @param limit - the most films to look up in one run
   * @returns the torrents module's report of the lookup, with the films skipped as too fresh
   */
  async run(parameters: PipelineRunParameters, limit: number) {
    const { db, torrents, torrentProviders } = this.deps;
    const candidates = await new ReadTorrentCandidates(db).read(limit);
    return torrents.lookupMany({
      imdbIds: candidates.imdbIds,
      providers: torrentProviders.forOperator(parameters.torrent_providers),
      limit,
      skippedTooFresh: candidates.tooFresh,
    });
  }
}
