/**
 * @packageDocumentation
 *
 * Doing what an operation asks for, and logging it. Each operation is the work
 * the manual triggers used to do: a pipeline run (scrape, enrich, look up
 * torrents), an OMDB backfill, a start of the daily notification. They run to
 * the end inside the request, and what they return is stored as the
 * operation's result (snake_case, as the API shows it). It changes the
 * operations log and every module the pipeline touches.
 */

import { errorMessage, logError } from '@/utils/log';
import { logInfo } from '@/utils/log/log';
import { ReadPendingMovies } from './read-pending-movies';
import { ReadTorrentCandidates } from './read-torrent-candidates';
import { ScrapeSources } from './scrape-sources';
import type { Database } from '@/lib/cloudflare';
import type { MoviesService } from '@/domain/modules/movies';
import type {
  OperationRow,
  OperationsService,
} from '@/domain/modules/operations';
import type { SourcesService } from '@/domain/modules/sources';
import type { GenresService } from '@/domain/modules/genres';
import type { OmdbService } from '@/domain/modules/omdb';
import type { PeopleService } from '@/domain/modules/people';
import type { TmdbService } from '@/domain/modules/tmdb';
import type {
  TorrentProvider,
  TorrentProviderName,
  TorrentsService,
} from '@/domain/modules/torrents';
import type {
  OperationRequest,
  PipelineRunParameters,
} from './run-operation-types';

/** Starts the daily notification, which runs apart from the request. */
export interface NotifyTrigger {
  /** Start one run and say where it is. */
  start(): Promise<Record<string, unknown>>;
}

/** What an operation needs: the services it drives, as far as it drives them. */
export interface OperationDeps {
  /** For the read models only. */
  readonly db: Database;
  readonly operations: Pick<OperationsService, 'start' | 'finish' | 'get'>;
  readonly sources: Pick<SourcesService, 'slugs' | 'scrapePage'>;
  readonly movies: Pick<MoviesService, 'recordRelease'>;
  readonly genres: Pick<GenresService, 'ensure'>;
  readonly tmdb: Pick<
    TmdbService,
    'enrichMovie' | 'backfillFromRawCredits' | 'recomputeTalentScores'
  >;
  readonly people: Pick<PeopleService, 'listPendingIds' | 'enrichOne'>;
  readonly omdb: Pick<OmdbService, 'sweepPending'>;
  readonly torrents: Pick<TorrentsService, 'lookupMany'>;
  readonly torrentProviders: {
    forOperator(
      names: readonly TorrentProviderName[] | undefined,
    ): readonly TorrentProvider[];
  };
  readonly notify: NotifyTrigger;
}

/**
 * Enrich a small fixed batch. The caps keep one Worker invocation comfortably
 * under the per-invocation subrequest limit, with no runtime budget
 * bookkeeping; the real recurring enrichment is the scheduled EnrichWorkflow.
 */
async function enrichBatch({
  db,
  genres,
  tmdb,
  people,
}: OperationDeps): Promise<{
  movies: number;
  people: number;
  talent_scored: number;
}> {
  await genres.ensure();
  const movieIds = await new ReadPendingMovies(db).read(12);
  // eslint-disable-next-line functional/no-loop-statements -- enriched one at a time, in order, to stay within the API's concurrency budget
  for (const imdbId of movieIds) {
    await tmdb.enrichMovie(imdbId);
  }
  await tmdb.backfillFromRawCredits();
  const peopleIds = await people.listPendingIds(12);
  // eslint-disable-next-line functional/no-loop-statements -- enriched one at a time, in order, to stay within the API's concurrency budget
  for (const personId of peopleIds) {
    await people.enrichOne(personId);
  }
  return {
    movies: movieIds.length,
    people: peopleIds.length,
    talent_scored: await tmdb.recomputeTalentScores(),
  };
}

/** Scrape the sources, one after another so one failing cannot lose the rest. */
async function scrape(
  { sources, movies }: OperationDeps,
  parameters: PipelineRunParameters,
  slugs: readonly string[],
): Promise<Record<string, unknown>> {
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

/** A pipeline run: the steps asked for, in order. */
async function pipelineRun(
  deps: OperationDeps,
  parameters: PipelineRunParameters,
): Promise<Record<string, unknown>> {
  const startedAt = new Date().toISOString();
  const sourceSlugs = deps.sources.slugs();
  const slugs = parameters.source ? [parameters.source] : sourceSlugs;
  const pages = parameters.steps.includes('scrape')
    ? await scrape(deps, parameters, slugs)
    : {};
  const enrich = parameters.steps.includes('enrich')
    ? await enrichBatch(deps)
    : undefined;
  const limit = 200;
  const torrents = parameters.steps.includes('torrents')
    ? await findTorrents(deps, parameters, limit)
    : undefined;
  const finishedAt = new Date().toISOString();
  logInfo({
    event: 'operations.pipeline_run.completed',
    sources: slugs,
    steps: [...parameters.steps],
    durationMs: Date.parse(finishedAt) - Date.parse(startedAt),
  });
  return {
    sources: slugs,
    started_at: startedAt,
    finished_at: finishedAt,
    pages,
    enrich,
    torrents,
  };
}

/** Look up the films that are due a torrent lookup. */
async function findTorrents(
  { db, torrents, torrentProviders }: OperationDeps,
  parameters: PipelineRunParameters,
  limit: number,
) {
  const candidates = await new ReadTorrentCandidates(db).read(limit);
  return torrents.lookupMany({
    imdbIds: candidates.imdbIds,
    providers: torrentProviders.forOperator(parameters.torrent_providers),
    limit,
    skippedTooFresh: candidates.tooFresh,
  });
}

/** Run the operation asked for and return its result. Throws when it fails. */
async function perform(
  request: OperationRequest,
  deps: OperationDeps,
): Promise<Record<string, unknown>> {
  switch (request.type) {
    case 'pipeline_run': {
      return pipelineRun(deps, request.parameters);
    }
    case 'omdb_backfill': {
      const swept = await deps.omdb.sweepPending(request.parameters.limit);
      return {
        limit: request.parameters.limit,
        scanned: swept.scanned,
        found: swept.found,
        not_found: swept.notFound,
        errored: swept.errored,
      };
    }
    default: {
      return deps.notify.start();
    }
  }
}

export class RunOperation {
  constructor(private readonly deps: OperationDeps) {}

  /**
   * Run an operation now and log it: started, then succeeded with its result or
   * failed with the error.
   *
   * @param request - the operation and its checked parameters
   * @returns the operation's row as logged
   */
  async run(request: OperationRequest): Promise<OperationRow> {
    const id = crypto.randomUUID();
    const { type, parameters } = request;
    await this.deps.operations.start({
      id,
      type,
      parameters,
      createdAt: new Date().toISOString(),
    });
    try {
      const result = await perform(request, this.deps);
      await this.deps.operations.finish(
        id,
        'succeeded',
        result,
        new Date().toISOString(),
      );
    } catch (error) {
      logError({
        event: 'operations.failed',
        id,
        type,
        error: errorMessage(error),
      });
      await this.deps.operations.finish(
        id,
        'failed',
        { error: errorMessage(error) },
        new Date().toISOString(),
      );
    }
    return (await this.deps.operations.get(id))!;
  }
}
