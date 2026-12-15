/**
 * @packageDocumentation
 *
 * The composition root: the only file that builds the module services and
 * satisfies their ports. Request handlers call {@link services}; a Cloudflare
 * Workflow, which has its own bindings, calls {@link servicesFor}. Both build
 * the services fresh on each call and keep no state.
 *
 * @example
 * ```ts
 * const { movies, sources } = services();
 * ```
 */

import { runtime } from '@/lib/cloudflare';
import { OmdbClient } from './adapters/omdb/client';
import { RottenTomatoesClient } from './adapters/rottentomatoes/client';
import { SourceRegistry } from './adapters/sources/registry';
import { TmdbClient } from './adapters/tmdb/client';
import { database, databaseFrom } from './db/client';
import { MovieRepository, MoviesService } from './modules/movies';
import { OperationRepository, OperationsService } from './modules/operations';
import { RankingRepository, RankingsService } from './modules/rankings';
import { WebPushSender } from './adapters/webpush/send';
import { PushService, PushSubscriptionRepository } from './modules/push';
import { SourcesRepository, SourcesService } from './modules/sources';
import { GenresRepository, GenresService } from './modules/genres';
import { OmdbService } from './modules/omdb';
import { PeopleRepository, PeopleService } from './modules/people';
import { OmdbRepository, TmdbRepository, TmdbService } from './modules/tmdb';
import {
  ApibayProvider,
  DefaultProviders,
  TorrentioProvider,
} from './adapters/torrents';
import { TorrentRepository, TorrentsService } from './modules/torrents';
import {
  browserTransport,
  genericTransport,
  proxyTransport,
  withRetry,
} from './transport';
import type { Database } from './db/client';
import type { NotifyTrigger } from './workflows';
import type { TorrentProvider, TorrentProviderName } from './modules/torrents';

/** The torrent providers each caller uses, each over its own transport. */
export interface TorrentProviders {
  /** What a single film's lookup in a Workflow asks. */
  forMovie(): readonly TorrentProvider[];
  /** What an operator's pipeline run asks: the named providers, or the defaults. */
  forOperator(
    names: readonly TorrentProviderName[] | undefined,
  ): readonly TorrentProvider[];
}

/** Every service the entry points use. */
export interface Services {
  /** The client, for the documented read models only. */
  readonly db: Database;
  readonly sources: SourcesService;
  readonly movies: MoviesService;
  /** TMDB's genre dictionary. */
  readonly genres: GenresService;
  /** The directors and cast credited on the films, with their prestige. */
  readonly people: PeopleService;
  /** The films' TMDB data and talent scores. */
  readonly tmdb: TmdbService;
  /** The films' OMDb ratings. */
  readonly omdb: OmdbService;
  readonly torrents: TorrentsService;
  /** The owner's answers and the scorers' scores. */
  readonly rankings: RankingsService;
  readonly torrentProviders: TorrentProviders;
  readonly push: PushService;
  readonly operations: OperationsService;
  /** Starts the daily notification Workflow. */
  readonly notify: NotifyTrigger;
}

/**
 * Build the services over a D1 client and the Worker's environment. Each
 * service is built when it is read, because some need a key the deployment may
 * not set (the sources and TMDB refuse to start without theirs); a caller pays
 * only for what it uses.
 */
export function servicesFor(env: CloudflareEnv, db: Database): Services {
  const tmdbClient = (): TmdbClient =>
    new TmdbClient({ apiKey: env.TMDB_API_KEY }, withRetry(genericTransport()));
  const people = (): PeopleService =>
    new PeopleService(tmdbClient(), new PeopleRepository(db), {
      all: async () => tmdb().referencedPeople(),
      forMovie: async (imdbId) => tmdb().peopleForMovie(imdbId),
    });
  const tmdb = (): TmdbService =>
    new TmdbService(
      tmdbClient(),
      new TmdbRepository(db),
      { prestigeById: async () => people().prestigeById() },
      new RottenTomatoesClient(
        { appId: env.RT_SEARCH_APP_ID, searchKey: env.RT_SEARCH_KEY },
        genericTransport(),
      ),
    );
  return {
    db,
    get sources() {
      return new SourcesService(
        new SourcesRepository(db),
        new SourceRegistry().buildSources(
          browserTransport(env.SCRAPINGANT_API_KEY),
          'scrapingant-browser',
        ),
      );
    },
    get movies() {
      return new MoviesService(new MovieRepository(db));
    },
    get genres() {
      return new GenresService(tmdbClient(), new GenresRepository(db));
    },
    get people() {
      return people();
    },
    get tmdb() {
      return tmdb();
    },
    get omdb() {
      const ratings = new OmdbRepository(db);
      return new OmdbService(
        new OmdbClient(
          { apiKey: env.OMDB_API_KEY },
          withRetry(genericTransport()),
        ),
        {
          pending: async (limit) => ratings.pending(limit),
          persist: async (imdbId, result, nowIso) =>
            ratings.persist(imdbId, result, nowIso),
          merge: async (imdbId, result, nowIso) =>
            ratings.merge(imdbId, result, nowIso),
        },
      );
    },
    get rankings() {
      return new RankingsService(new RankingRepository(db));
    },
    get torrents() {
      return new TorrentsService(new TorrentRepository(db));
    },
    torrentProviders: {
      forMovie: () =>
        new DefaultProviders().defaultProviders(
          withRetry(proxyTransport(env.SCRAPINGANT_API_KEY)),
          withRetry(genericTransport()),
        ),
      forOperator: (names) => {
        // apibay blocks Worker egress IPs, so it goes through ScrapingAnt.
        const proxied = withRetry(proxyTransport(env.SCRAPINGANT_API_KEY), {
          attempts: 6,
          baseDelayMs: 2000,
          jitterMs: 3000,
        });
        const direct = withRetry(genericTransport());
        return names
          ? names.map((name) =>
              name === 'torrentio'
                ? new TorrentioProvider({}, proxied)
                : new ApibayProvider({}, proxied),
            )
          : new DefaultProviders().defaultProviders(proxied, direct);
      },
    },
    get push() {
      return new PushService(
        new PushSubscriptionRepository(db),
        new WebPushSender({
          publicKey: env.VAPID_PUBLIC_KEY,
          privateKey: env.VAPID_PRIVATE_KEY,
          subject: env.VAPID_SUBJECT,
        }),
      );
    },
    get operations() {
      return new OperationsService(new OperationRepository(db));
    },
    notify: {
      start: async () => {
        const instance = await env.NOTIFY_WORKFLOW.create({ params: {} });
        return { instance_id: instance.id, status: await instance.status() };
      },
    },
  };
}

/** The services for the current request's bindings. */
export function services(): Services {
  return servicesFor(runtime.env(), database());
}

/** The services for a Workflow, from its own bindings. */
export function servicesOf(env: CloudflareEnv): Services {
  return servicesFor(env, databaseFrom(env.DB));
}
