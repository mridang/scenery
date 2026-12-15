/**
 * @packageDocumentation
 *
 * D1-backed store of the owner's answers and the scorers' scores.
 */

import { eq, sql } from 'drizzle-orm';

import { filmAnswers, rankingScores } from './schema';
import type { Database } from '@/lib/cloudflare';
import type { Answer, FilmScore } from './model';
import type { RankingStore } from './ports';

/** The D1 implementation of {@link RankingStore}. */
export class RankingRepository implements RankingStore {
  /**
   * @param db - The D1 database.
   */
  public constructor(private readonly db: Database) {}

  /** Reads every answer: one row per answered film, which is what is asked for. */
  public async answers(): Promise<ReadonlyMap<string, Answer>> {
    const rows = await this.db
      .select({ imdbId: filmAnswers.imdb_id, answer: filmAnswers.answer })
      .from(filmAnswers);
    return new Map(rows.map((row) => [row.imdbId, row.answer]));
  }

  /** Insert or replace the one row a film has. */
  public async saveAnswer(
    imdbId: string,
    answer: Answer,
    nowIso: string,
  ): Promise<void> {
    await this.db
      .insert(filmAnswers)
      .values({ imdb_id: imdbId, answer, answered_at: nowIso })
      .onConflictDoUpdate({
        target: filmAnswers.imdb_id,
        set: { answer, answered_at: nowIso },
      });
  }

  /** Delete by primary key, saying whether a row went. */
  public async removeAnswer(imdbId: string): Promise<boolean> {
    const removed = await this.db
      .delete(filmAnswers)
      .where(eq(filmAnswers.imdb_id, imdbId))
      .returning({ imdbId: filmAnswers.imdb_id });
    return removed.length > 0;
  }

  /** Reads one scorer's rows through the primary key, whose first column is the scorer. */
  public async scores(scorer: string): Promise<ReadonlyMap<string, number>> {
    const rows = await this.db
      .select({ imdbId: rankingScores.imdb_id, score: rankingScores.score })
      .from(rankingScores)
      .where(eq(rankingScores.scorer, scorer));
    return new Map(rows.map((row) => [row.imdbId, row.score]));
  }

  /** One statement however many films, because the rows travel as one JSON value. */
  public async saveScores(
    scorer: string,
    scores: readonly FilmScore[],
    nowIso: string,
  ): Promise<void> {
    await this.db.run(sql`
      INSERT INTO ranking_scores (scorer, imdb_id, score, ranked_at)
      SELECT ${scorer}, value ->> 'imdbId', value ->> 'score', ${nowIso}
        FROM json_each(${JSON.stringify(scores)})
       WHERE TRUE
          ON CONFLICT (scorer, imdb_id)
          DO UPDATE SET score = excluded.score, ranked_at = excluded.ranked_at
    `);
  }
}
