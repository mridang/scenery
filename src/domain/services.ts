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
import { database, databaseFrom } from './db/client';
import { MovieRepository, MoviesService } from './modules/movies';
import { OperationRepository, OperationsService } from './modules/operations';
import {
  PushNotifier,
  PushService,
  PushSubscriptionRepository,
  WebPushSender,
} from './modules/push';
import {
  SourcesRepository,
  SourcesService,
  SourceRegistry,
} from './modules/sources';
import {
  OmdbService,
  TmdbClient,
  TmdbRepository,
  TmdbService,
} from './modules/tmdb';
import {
  TorrentRepository,
  TorrentsService,
  ApibayProvider,
  TorrentioProvider,
  DefaultProviders,
} from './modules/torrents';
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
  readonly tmdb: TmdbService;
  readonly omdb: OmdbService;
  readonly torrents: TorrentsService;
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
    get tmdb() {
      return new TmdbService(
        new TmdbClient(
          { apiKey: env.TMDB_API_KEY },
          withRetry(genericTransport()),
        ),
        new TmdbRepository(db),
      );
    },
    get omdb() {
      return new OmdbService(db, {
        apiKey: env.OMDB_API_KEY,
        transport: withRetry(genericTransport()),
      });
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
        // apibay needs the ScrapingAnt proxy (it blocks Worker egress IPs).
        // Torrentio is happy with a direct fetch from the Worker, which keeps
        // the common-case torrent lookup off the ScrapingAnt 1-concurrent
        // free-tier budget entirely. The retry wrap absorbs a transient 409.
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
      const repository = new PushSubscriptionRepository(db);
      return new PushService(
        repository,
        new PushNotifier(
          new WebPushSender({
            publicKey: env.VAPID_PUBLIC_KEY,
            privateKey: env.VAPID_PRIVATE_KEY,
            subject: env.VAPID_SUBJECT,
          }),
          repository,
        ),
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
