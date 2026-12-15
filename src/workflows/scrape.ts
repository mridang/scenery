import { WorkflowEntrypoint } from 'cloudflare:workers';

import { SCORER_IDS } from '@/domain/scoring';
import { servicesOf } from '@/domain/services';
import {
  RankFilms,
  ReadPendingMovies,
  ReadRankingFilms,
  RefreshFilm,
  ScrapeSources,
} from '@/domain/workflows';
import { errorMessage, logError } from '@/utils/log';
import { errorContext } from '@/utils/tracing';

import type { WorkflowEvent, WorkflowStep } from 'cloudflare:workers';

/**
 * Parameters accepted by {@link ScrapeWorkflow}.
 * @public
 */
export interface ScrapeWorkflowParams {
  /** Source slug; when omitted, every registered source runs. */
  sourceSlug?: string;
  /** Page numbers to scrape. Defaults to `[1]`. */
  pageNumbers?: number[];
}

/**
 * Granular scrape: one `step.do()` per (source, page). Each page is a
 * single ScrapingAnt fetch + its DB writes, independently retried and
 * checkpointed — a failure on page 7 doesn't re-scrape pages 1–6.
 * @public
 */
export class ScrapeWorkflow extends WorkflowEntrypoint<
  CloudflareEnv,
  ScrapeWorkflowParams
> {
  public override async run(
    event: WorkflowEvent<ScrapeWorkflowParams>,
    step: WorkflowStep,
  ) {
    await errorContext.set({
      'job.name': 'scrape',
      'workflow.instance_id': event.instanceId,
    });
    const sources = servicesOf(this.env).sources;
    const pageNumbers = event.payload.pageNumbers ?? [1];
    const slugs = event.payload.sourceSlug
      ? [event.payload.sourceSlug]
      : sources.slugs();
    const retry = { retries: { limit: 3, delay: '30 seconds' } } as const;

    // Every (source, page) is its own checkpointed `step.do`, run
    // sequentially. Collect the outcomes into entries and fold them into
    // the result map immutably.
    const pairs = slugs.flatMap((slug) =>
      pageNumbers.map((page) => ({ slug, page })),
    );
    const entries = await pairs.reduce<
      Promise<readonly (readonly [string, unknown])[]>
    >(async (accP, { slug, page }) => {
      const acc = await accP;
      const result = await step.do(
        `scrape:${slug}:${page}`,
        retry,
        async () => {
          const { sources: scraping, movies } = servicesOf(this.env);
          const [pageResult] = await new ScrapeSources(scraping, movies).run({
            sourceSlug: slug,
            pageNumbers: [page],
          });
          return pageResult;
        },
      );
      return [...acc, [`${slug}:${page}`, result] as const];
    }, Promise.resolve([]));
    const scraped = Object.fromEntries(entries);

    // Seed the genre dictionary once (idempotent, one TMDB call at most).
    await step.do('ensure-genres', retry, async () => {
      await servicesOf(this.env).genres.ensure();
      return { ok: true };
    });

    // Find the movies that still need enrichment and hand each off to its
    // own MovieWorkflow instance. The instance id is the imdb id, so a
    // second dispatch for a movie already in flight is a harmless no-op.
    const pending = await step.do('list-pending', retry, async () =>
      new ReadPendingMovies(servicesOf(this.env).db).read(40),
    );

    const dispatched = await pending.reduce<Promise<number>>(
      async (accP, imdbId, slot) => {
        const acc = await accP;
        const created = await step.do(`dispatch:${imdbId}`, async () => {
          try {
            await this.env.MOVIE_WORKFLOW.create({
              id: imdbId,
              // `slot` paces sibling instances by 5min/each after the
              // 24h sleep so they don't stampede ScrapingAnt's one-
              // concurrent free-tier limit.
              params: { imdbId, slot },
            });
            return true;
          } catch (error) {
            // An instance for this movie already exists — idempotent.
            if (
              error instanceof Error &&
              error.message.includes('already exists')
            ) {
              return false;
            }
            throw error;
          }
        });
        return acc + (created ? 1 : 0);
      },
      Promise.resolve(0),
    );

    // Ask again for films whose scores can still change. The sleep between
    // groups resumes the instance with a fresh subrequest budget.
    const due = await step.do('list-due-refresh', retry, async () =>
      servicesOf(this.env).tmdb.dueForRefresh(100),
    );
    const refreshed = await due.reduce<Promise<number>>(
      async (accP, film, index) => {
        const acc = await accP;
        if (index > 0 && index % 20 === 0) {
          await step.sleep(`refresh-pause:${index}`, '1 minute');
        }
        const answered = await step.do(
          `refresh:${film.imdbId}`,
          retry,
          async () => {
            const { tmdb, omdb } = servicesOf(this.env);
            return new RefreshFilm(tmdb, omdb).run(film);
          },
        );
        return acc + (answered ? 1 : 0);
      },
      Promise.resolve(0),
    );

    // Last, so that a ranking that fails costs none of the work above.
    const ranked = await this.rank(step);

    return { scraped, pending: pending.length, dispatched, refreshed, ranked };
  }

  /**
   * One step per scorer. A new container can take a while to be available, so
   * the step retries; a scorer that still fails is logged and skipped, and the
   * site keeps its previous scores.
   */
  private async rank(step: WorkflowStep): Promise<number> {
    return SCORER_IDS.reduce<Promise<number>>(async (accP, scorer) => {
      const acc = await accP;
      try {
        const scored = await step.do(
          `rank:${scorer}`,
          {
            retries: { limit: 4, delay: '30 seconds', backoff: 'exponential' },
            timeout: '5 minutes',
          },
          async () => {
            const { db, rankings } = servicesOf(this.env);
            const ranker = this.env.RANKER.get(
              this.env.RANKER.idFromName(scorer),
            );
            return new RankFilms(
              rankings,
              new ReadRankingFilms(db),
              {
                run: async (id, data) => ranker.run({ scorer: id, ...data }),
              },
              this.env.CF_VERSION_METADATA.id,
            ).run(scorer, new Date());
          },
        );
        return acc + scored;
      } catch (error) {
        logError({
          event: 'ranking.failed',
          scorer,
          error: errorMessage(error),
        });
        return acc;
      }
    }, Promise.resolve(0));
  }
}
