/**
 * @packageDocumentation
 *
 * Database access for the people module: the `tmdb_people` table and nothing
 * else.
 */

import { isNull, sql } from 'drizzle-orm';

import { tmdbPeople } from './schema';
import type { Database } from '@/lib/cloudflare';
import type { TmdbPersonResponse } from './model';

/** Reads and writes `tmdb_people` so the service never sees the schema. */
export class PeopleRepository {
  /** @param db - The Drizzle client the rows are read from and written to. */
  public constructor(private readonly db: Database) {}

  /** The ids of every person already stored, used to skip people that need no fetch. */
  public async knownPeopleIds(): Promise<Set<number>> {
    const rows = await this.db.select({ id: tmdbPeople.id }).from(tmdbPeople);
    return new Set<number>(rows.map((row) => row.id));
  }

  /**
   * The people stored without a prestige score, which covers rows written
   * before the score existed. It is answered from the prestige index.
   */
  public async stalePeopleIds(): Promise<Set<number>> {
    const rows = await this.db
      .select({ id: tmdbPeople.id })
      .from(tmdbPeople)
      .where(isNull(tmdbPeople.prestige_score));
    return new Set<number>(rows.map((row) => row.id));
  }

  /**
   * Stores a person with their computed prestige, replacing any earlier row.
   * @param person - The TMDB response.
   * @param fallbackId - The id to store under when the response carries none.
   * @param prestige - The log-scale prestige score.
   * @param totalCredits - The number of cast plus directing credits.
   * @param raw - The raw response body, kept so scoring can be redone.
   * @param now - The fetch time as an ISO string.
   */
  public async upsertPerson(
    person: TmdbPersonResponse,
    fallbackId: number,
    prestige: number,
    totalCredits: number,
    raw: string,
    now: string,
  ): Promise<void> {
    const values = {
      name: person.name ?? null,
      popularity: person.popularity ?? null,
      known_for_department: person.known_for_department ?? null,
      prestige_score: prestige,
      total_credits: totalCredits,
      fetched_at: now,
      raw_response: raw,
    };
    await this.db
      .insert(tmdbPeople)
      .values({ id: person.id ?? fallbackId, ...values })
      .onConflictDoUpdate({
        target: tmdbPeople.id,
        set: values,
      });
  }

  /**
   * Maps each person id to the score used for ranking: the prestige score,
   * or the popularity for a person that has none yet. People with neither
   * are left out.
   */
  public async peoplePrestigeMap(): Promise<Map<number, number>> {
    const rows = await this.db
      .select({
        id: tmdbPeople.id,
        pop: sql<
          number | null
        >`COALESCE(${tmdbPeople.prestige_score}, ${tmdbPeople.popularity})`.as(
          'pop',
        ),
      })
      .from(tmdbPeople);
    return new Map<number, number>(
      rows
        .filter((row): row is { id: number; pop: number } => row.pop !== null)
        .map((row) => [row.id, row.pop]),
    );
  }
}
