/**
 * @packageDocumentation
 *
 * The ranking job the container runs once: fetch the data, train, send the
 * scores back.
 */

import { LambdaMartRanker } from '../lib/ranking/lambdamart';
import type { ScorerId } from '../domain/scoring';
import type { Ranker, RankingData } from '../lib/ranking';

/** The ranker of every scorer. */
const RANKERS: Readonly<Record<ScorerId, Ranker>> = {
  lambdamart: new LambdaMartRanker(),
};

/** What the job is asked to do. */
export interface RankingJobInput extends RankingData {
  readonly scorer: ScorerId;
}

/** Talks to the Worker that started the container and runs the ranker. */
export class RankingJob {
  /**
   * @param send - `fetch`, which the container's only route out goes through.
   * @param host - The name the Worker answers on.
   */
  public constructor(
    private readonly send: typeof fetch,
    // eslint-disable-next-line sonarjs/no-clear-text-protocols, unicorn/prefer-https -- the Worker intercepts this name inside the host; nothing goes on a network
    private readonly host = 'http://job.internal',
  ) {}

  /** Do the job once; rejects when either request fails. */
  public async run(): Promise<void> {
    const asked = await this.send(`${this.host}/input`);
    if (!asked.ok) {
      throw new Error(`No input: ${asked.status}`);
    }
    const input = await asked.json<RankingJobInput>();
    const scores = await RANKERS[input.scorer].rank(input);
    const sent = await this.send(`${this.host}/output`, {
      method: 'POST',
      body: JSON.stringify({ scores }),
    });
    if (!sent.ok) {
      throw new Error(`Output refused: ${sent.status}`);
    }
  }
}
