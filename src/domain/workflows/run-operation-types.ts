/**
 * @packageDocumentation
 *
 * What an operator can ask for through `POST /api/operations`, as checked
 * parameters: one shape per `type`, so the code that runs an operation never
 * has to re-check what it was given. It also holds the services an operation
 * drives, so every operation step takes the same dependencies from one place.
 */

import type { Database } from '@/lib/cloudflare';
import type { MoviesService } from '@/domain/modules/movies';
import type { OperationsService } from '@/domain/modules/operations';
import type { SourceSlug, SourcesService } from '@/domain/modules/sources';
import type { GenresService } from '@/domain/modules/genres';
import type { OmdbService } from '@/domain/modules/omdb';
import type { PeopleService } from '@/domain/modules/people';
import type { TmdbService } from '@/domain/modules/tmdb';
import type {
  TorrentProvider,
  TorrentProviderName,
  TorrentsService,
} from '@/domain/modules/torrents';

/** The steps of a pipeline run, in the order they happen. */
export const PIPELINE_STEPS = ['scrape', 'enrich', 'torrents'] as const;
export type PipelineStep = (typeof PIPELINE_STEPS)[number];

/** Most pages a pipeline run may backfill: each one costs outbound fetches. */
export const MAX_BACKFILL_PAGES = 100;

/** Smallest and largest OMDB sweep, and the size of one that does not say. */
export const MIN_OMDB_LIMIT = 1;
export const MAX_OMDB_LIMIT = 200;
export const DEFAULT_OMDB_LIMIT = 25;

/** Parameters of a `pipeline_run`. */
export interface PipelineRunParameters {
  /** Run just this source; otherwise every registered source. */
  readonly source?: SourceSlug;
  /** How many listing pages to scrape per source (1 when 0). */
  readonly backfill_pages: number;
  /** Which steps to run. */
  readonly steps: readonly PipelineStep[];
  /** Which torrent providers to ask; the defaults when absent. */
  readonly torrent_providers?: readonly TorrentProviderName[];
}

/** An operation to run, with its checked parameters. */
export type OperationRequest =
  | {
      readonly type: 'pipeline_run';
      readonly parameters: PipelineRunParameters;
    }
  | {
      readonly type: 'omdb_backfill';
      readonly parameters: { readonly limit: number };
    }
  | {
      readonly type: 'push_trigger';
      readonly parameters: Readonly<Record<string, never>>;
    };

/**
 * Starts the daily notification. The notification runs apart from the request,
 * so the operation only has to say that it started and where.
 */
export interface NotifyTrigger {
  /**
   * Start one notification run.
   *
   * @returns where the run is, as stored on the operation's result
   */
  start(): Promise<Record<string, unknown>>;
}

/**
 * The services the operations drive, as far as they drive them. Each entry is
 * narrowed to the methods an operation calls, so a test can supply only those.
 */
export interface OperationDeps {
  /** The database, for the read models only. Writes go through the services. */
  readonly db: Database;
  /** Records each operation in the operations log. */
  readonly operations: Pick<OperationsService, 'start' | 'finish' | 'get'>;
  /** The sources the pipeline scrapes. */
  readonly sources: Pick<SourcesService, 'slugs' | 'scrapePage'>;
  /** Stores the releases that scraping finds. */
  readonly movies: Pick<MoviesService, 'recordRelease'>;
  /** Makes sure the genres a movie refers to exist. */
  readonly genres: Pick<GenresService, 'ensure'>;
  /** Enriches movies from TMDB and scores talent. */
  readonly tmdb: Pick<
    TmdbService,
    'enrichMovie' | 'backfillFromRawCredits' | 'recomputeTalentScores'
  >;
  /** Enriches the people credited on movies. */
  readonly people: Pick<PeopleService, 'listPendingIds' | 'enrichOne'>;
  /** Sweeps OMDB for the ratings still missing. */
  readonly omdb: Pick<OmdbService, 'sweepPending'>;
  /** Looks up torrents for the films that are due one. */
  readonly torrents: Pick<TorrentsService, 'lookupMany'>;
  /** Chooses the torrent providers an operator asked for, or the defaults. */
  readonly torrentProviders: {
    /**
     * Resolve the provider names an operator asked for.
     *
     * @param names - the names asked for, or `undefined` for the defaults
     * @returns the providers to query, in the order given
     */
    forOperator(
      names: readonly TorrentProviderName[] | undefined,
    ): readonly TorrentProvider[];
  };
  /** Starts the daily notification. */
  readonly notify: NotifyTrigger;
}
