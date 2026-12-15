/**
 * @packageDocumentation
 *
 * D1-backed store of the owner's answers and the scorers' scores.
 */

import { sql } from 'drizzle-orm';

import { answerEvents, rankingRuns, rankingRunScores } from './schema';
import type { Database } from '@/lib/cloudflare';
import type { Answer, FilmScore, RankingRun } from './model';
import type { RankingStore } from './ports';

/** The D1 implementation of {@link RankingStore}. It only ever inserts. */
export class RankingRepository implements RankingStore {
  /**
   * @param db - The D1 database.
   */
  public constructor(private readonly db: Database) {}

  /** The newest event of each film, found through `answer_events_film_idx`. */
  public async answers(): Promise<ReadonlyMap<string, Answer>> {
    const rows = await this.db.all<{ imdb_id: string; answer: Answer }>(sql`
      SELECT imdb_id, answer
        FROM answer_events
       WHERE id IN (SELECT MAX(id) FROM answer_events GROUP BY imdb_id)
         AND answer IS NOT NULL
    `);
    return new Map(rows.map((row) => [row.imdb_id, row.answer]));
  }

  /** The end of the primary key. */
  public async lastAnswerId(): Promise<number> {
    const rows = await this.db.all<{ id: number | null }>(
      sql`SELECT MAX(id) AS id FROM answer_events`,
    );
    return rows[0]?.id ?? 0;
  }

  /** Append the answer. */
  public async saveAnswer(
    imdbId: string,
    answer: Answer,
    nowIso: string,
  ): Promise<void> {
    await this.db
      .insert(answerEvents)
      .values({ imdb_id: imdbId, answer, answered_at: nowIso })
      .run();
  }

  /** Append a null answer, only if the film's newest event is an answer. */
  public async removeAnswer(imdbId: string, nowIso: string): Promise<boolean> {
    const added = await this.db.all<{ id: number }>(sql`
      INSERT INTO answer_events (imdb_id, answer, answered_at)
      SELECT imdb_id, NULL, ${nowIso}
        FROM answer_events
       WHERE id = (SELECT MAX(id) FROM answer_events WHERE imdb_id = ${imdbId})
         AND answer IS NOT NULL
      RETURNING id
    `);
    return added.length > 0;
  }

  /** The newest run by index, then its rows by primary key. */
  public async scores(scorer: string): Promise<ReadonlyMap<string, number>> {
    const rows = await this.db.all<{ imdb_id: string; score: number }>(sql`
      SELECT imdb_id, score
        FROM ranking_run_scores
       WHERE run_id = (SELECT MAX(id) FROM ranking_runs WHERE scorer = ${scorer})
    `);
    return new Map(rows.map((row) => [row.imdb_id, row.score]));
  }

  /**
   * One batch, which D1 runs as a transaction, so a run is never seen without
   * its scores. The input is stored gzipped: a row is limited to 2 MB.
   */
  public async saveRun(
    run: RankingRun,
    scores: readonly FilmScore[],
    nowIso: string,
  ): Promise<void> {
    const input = await this.compress(run.input);
    await this.db.batch([
      this.db.insert(rankingRuns).values({
        scorer: run.scorer,
        ranked_at: nowIso,
        version: run.version,
        settings: run.settings,
        answers_through: run.answersThrough,
        input: sql`${input}`,
      }),
      this.db.insert(rankingRunScores).select(sql`
        SELECT (SELECT MAX(id) FROM ranking_runs WHERE scorer = ${run.scorer}),
               value ->> 'imdbId', value ->> 'score'
          FROM json_each(${JSON.stringify(scores)})
      `),
    ]);
  }

  /** `value` as gzipped JSON. */
  public async compress(value: unknown): Promise<Uint8Array> {
    const gzipped = new Blob([JSON.stringify(value)])
      .stream()
      .pipeThrough(new CompressionStream('gzip'));
    return new Uint8Array(await new Response(gzipped).arrayBuffer());
  }
}
