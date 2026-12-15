/**
 * @packageDocumentation
 *
 * The Worker's side of the ranking container: the Durable Object that starts it
 * and the entrypoint that answers its requests. The container has no internet
 * access and no credentials; `job.internal` is all it can reach.
 */

import { DurableObject, WorkerEntrypoint } from 'cloudflare:workers';

import type { RankingData } from '@/lib/ranking';
import type { ScorerId } from '@/domain/scoring';

/** What the container is given. */
export interface RankerInput extends RankingData {
  readonly scorer: ScorerId;
}

/** Starts one container per ranking and waits for it to finish. */
export class Ranker extends DurableObject<CloudflareEnv> {
  /**
   * The job in flight. It stays in memory because the object lives as long as
   * `run` waits on the container, and a stored value is limited to 2 MB, which
   * the rows outgrow as the catalog grows.
   */
  private job: RankerInput | null = null;

  /** What the container sent back. */
  private scores: readonly number[] | null = null;

  /** The data the running container may ask for. */
  public async input(): Promise<RankerInput | null> {
    return this.job;
  }

  /** Keep what the container sent back. */
  public async save(scores: readonly number[]): Promise<void> {
    this.scores = scores;
  }

  /** What has arrived; a method, so that `run` reads it afresh after waiting. */
  public sent(): readonly number[] | null {
    return this.scores;
  }

  /** Run the job to completion and return its scores. */
  public async run(input: RankerInput): Promise<readonly number[]> {
    const { container, id } = this.ctx;
    if (!container) {
      throw new Error('The Ranker has no container');
    }
    this.scores = null;
    this.job = input;
    if (container.running) {
      await container.destroy();
    }
    // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion -- the generated types do not list this Worker's entrypoints
    const exports = this.ctx.exports as unknown as {
      JobIo(options: { props: { id: string } }): Fetcher;
    };
    await container.interceptOutboundHttp(
      'job.internal',
      exports.JobIo({ props: { id: id.toString() } }),
    );
    container.start({ enableInternet: false });
    await container.monitor();
    const scores = this.sent();
    this.job = null;
    if (!scores) {
      throw new Error('The ranking job sent no scores');
    }
    return scores;
  }
}

/** Answers the container: `/input` gives the data, `/output` takes the scores. */
export class JobIo extends WorkerEntrypoint<CloudflareEnv> {
  /** Serve the container's two requests. */
  public override async fetch(request: Request): Promise<Response> {
    // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion -- the props given to JobIo above
    const { id } = (this.ctx as unknown as { props: { id: string } }).props;
    const ranker = this.env.RANKER.get(this.env.RANKER.idFromString(id));
    const { pathname } = new URL(request.url);
    if (pathname === '/input' && request.method === 'GET') {
      return Response.json(await ranker.input());
    }
    if (pathname === '/output' && request.method === 'POST') {
      const { scores } = await request.json<{ scores: number[] }>();
      await ranker.save(scores);
      return new Response(null, { status: 204 });
    }
    return new Response(null, { status: 404 });
  }
}
