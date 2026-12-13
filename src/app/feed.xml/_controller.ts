/**
 * @packageDocumentation
 *
 * The `/feed.xml` controller: it takes the catalog database and the transport
 * for the tracker list from its caller, so the route supplies the runtime pieces
 * and a test supplies its own database and a stub transport.
 */

import { TrackerList } from '@/domain/adapters/torrents';
import { ReadCatalog, ViewOptionsParser } from '@/domain/workflows';
import { buildFeed } from './_lib/rss';
import type { Services } from '@/domain/services';
import type { ScoredMovie } from '@/domain/workflows';
import type { NextRequest } from 'next/server';

/** What the controller needs from its caller. */
export interface FeedControllerDeps {
  /** The catalog database the feed reads. */
  readonly db: Services['db'];
  /** The fetch that reads the live tracker list. */
  readonly transport: typeof fetch;
}

/** Renders the RSS 2.0 feed of the catalog for one request. */
export class FeedController {
  /**
   * @param deps - The catalog database and the tracker-list transport.
   */
  public constructor(private readonly deps: FeedControllerDeps) {}

  /** Answers the feed for the request's view, language, sort, limit and budget. */
  public async handle(request: NextRequest): Promise<Response> {
    const url = request.nextUrl;
    const { lang, sort, view } = new ViewOptionsParser().parseViewOptions({
      lang: url.searchParams.get('lang'),
      sort: url.searchParams.get('sort'),
      view: url.searchParams.get('view'),
    });
    const limit = Math.min(
      Math.max(1, Number(url.searchParams.get('limit') ?? '100')),
      500,
    );
    // Disk-space gate: ?budgetGb=500 cuts items off once cumulative size
    // would overflow. Items without a measured torrent size are excluded
    // when this param is set (we can't budget what we don't measure).
    const budgetGbRaw = url.searchParams.get('budgetGb');
    const budgetBytes =
      budgetGbRaw === null
        ? null
        : Math.max(0, Number(budgetGbRaw)) * 1_000_000_000;

    const catalog = ReadCatalog.fromDatabase(this.deps.db);
    const { movies } = await catalog.view({ lang, sort, view });
    const trackers = await new TrackerList().bestTrackers(this.deps.transport);

    // In plan view, only emit movies that actually fit.
    const eligible: readonly ScoredMovie[] =
      view === 'plan' ? movies.filter((movie) => movie.fits) : movies;

    // `cumBytes` is the SQL-computed running total in the feed's sort order,
    // so keeping the sized rows whose total stays within budget is a simple
    // threshold filter — no cumulative summing in JS, and (since the total
    // is monotonic) the kept rows are exactly the in-budget prefix.
    const usable: readonly ScoredMovie[] =
      budgetBytes === null
        ? eligible
        : eligible.filter(
            (movie) =>
              (movie.row.best_size_bytes ?? 0) > 0 &&
              movie.cumBytes <= budgetBytes,
          );

    const qs = url.searchParams.toString();
    const xml = buildFeed({
      items: usable.slice(0, limit),
      trackers,
      view,
      lang,
      sort,
      selfHref: `${url.origin}/feed.xml?${qs}`,
      altHref: `${url.origin}/?${qs}`,
      updated: new Date(),
    });

    return new Response(xml, {
      headers: {
        'Content-Type': 'application/rss+xml; charset=utf-8',
        // The catalog only changes once a day (the 06:00 UTC cron), so the
        // edge caches the feed for 6h and serves it stale for up to a day
        // while it revalidates. Browsers hold it briefly (5 min).
        'Cache-Control':
          'public, max-age=300, s-maxage=21600, stale-while-revalidate=86400',
        Vary: 'Accept-Encoding',
      },
    });
  }
}
