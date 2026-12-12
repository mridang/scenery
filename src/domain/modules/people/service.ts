/**
 * @packageDocumentation
 *
 * The people module's service: fetches the directors and cast the stored films
 * credit and scores them.
 */

import { Prestige } from './model';
import type { MovieReferences, PersonSource } from './ports';
import type { PeopleRepository } from './repository';

/**
 * Enrichment of the people behind the films, in small units of work so a
 * Workflow step or queue consumer can run exactly as much as its subrequest
 * budget allows. Every method is idempotent: after a partial failure a rerun
 * picks up whatever is still missing.
 */
export class PeopleService {
  /**
   * @param source - Where a person's filmography comes from.
   * @param repo - Where people are stored.
   * @param references - Which people the stored films credit.
   */
  public constructor(
    private readonly source: PersonSource,
    private readonly repo: PeopleRepository,
    private readonly references: MovieReferences,
  ) {}

  /**
   * Lists the credited people that are not stored yet or lack a prestige
   * score. Each id is one unit of work for {@link PeopleService.enrichOne}.
   * @param limit - The most ids to return.
   */
  public async listPendingIds(limit: number): Promise<number[]> {
    const wanted = await this.references.all();
    if (wanted.size === 0) {
      return [];
    }
    const have = await this.repo.knownPeopleIds();
    const stale = await this.repo.stalePeopleIds();
    const todo = new Set<number>([...wanted].filter((id) => !have.has(id)));
    return [...todo.union(stale)].slice(0, limit);
  }

  /**
   * Fetches one person's filmography and stores their prestige score. Costs
   * one TMDB subrequest.
   * @param personId - TMDB's person id.
   * @returns True when stored, false when the fetch failed (nothing is written).
   */
  public async enrichOne(personId: number): Promise<boolean> {
    const result = await this.source.getPersonWithCredits(personId);
    if (!result.ok) {
      return false;
    }
    const { prestige, totalCredits } = Prestige.of(result.value);
    await this.repo.upsertPerson(
      result.value,
      personId,
      prestige,
      totalCredits,
      result.raw,
      new Date().toISOString(),
    );
    return true;
  }

  /**
   * Fetches the cast and directors of one film that are not stored yet. A
   * film credits about six people, minus those already held, so one call costs
   * a handful of subrequests at most.
   * @param imdbId - The film's IMDb id.
   * @returns How many people were newly stored.
   */
  public async enrichForMovie(imdbId: string): Promise<number> {
    const referenced = await this.references.forMovie(imdbId);
    if (referenced.length === 0) {
      return 0;
    }
    const have = await this.repo.knownPeopleIds();
    const todo = referenced.filter((id) => !have.has(id));
    return todo.reduce<Promise<number>>(
      async (stored, id) =>
        (await stored) + ((await this.enrichOne(id)) ? 1 : 0),
      Promise.resolve(0),
    );
  }

  /** Every stored person's ranking score by id, for scoring films by their people. */
  public async prestigeById(): Promise<Map<number, number>> {
    return this.repo.peoplePrestigeMap();
  }
}
