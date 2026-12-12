/**
 * @packageDocumentation
 *
 * The tmdb module's two services. {@link TmdbService} turns TMDB lookups into
 * stored film, genre and people rows; {@link OmdbService} does the same for
 * OMDb ratings. Both are split into small units of work so a workflow step or
 * queue consumer can run exactly as much as its subrequest budget allows.
 */

import { z } from 'zod';

import { OmdbOutcome, Prestige } from './model';
import type { EnrichVerdict } from './model';
import type { OmdbRepository, TmdbRepository } from './repository';
import type { OmdbApi, TmdbApi } from './ports';

/** The JSON array of TMDB ids stored in `cast_ids` and `director_ids`. */
const ID_LIST = z.array(z.number());

/**
 * TMDB enrichment, exposed as granular units of work, one per public method,
 * so a caller can run as much as fits its own subrequest budget and
 * checkpoint between units.
 *
 * Every method is idempotent: re-running after a partial failure picks up
 * whatever is still pending. Fetch failures are recorded against the row, not
 * thrown, except for the genre dictionary which has no row to record on.
 */
export class TmdbService {
  public constructor(
    private readonly client: TmdbApi,
    private readonly repo: TmdbRepository,
  ) {}

  /**
   * Replaces the genre table with TMDB's current dictionary.
   * @returns How many genres were written.
   * @throws When TMDB cannot be reached or answers with something unusable.
   */
  public async refreshGenres(): Promise<number> {
    const result = await this.client.getMovieGenres();
    if (!result.ok) {
      throw new Error(`tmdb genres: ${result.error}`);
    }
    // eslint-disable-next-line functional/no-loop-statements -- genres are upserted one at a time, in order
    for (const genre of result.value) {
      await this.repo.upsertGenre(genre);
    }
    return result.value.length;
  }

  /** Fills the genre dictionary when it is empty and does nothing otherwise, so every run can call it first. */
  public async ensureGenres(): Promise<void> {
    if ((await this.repo.countGenres()) === 0) {
      await this.refreshGenres();
    }
  }

  /**
   * Enriches one film: a `/find` by IMDb id, then the film's credits. That is
   * at most two TMDB subrequests, well under any per-invocation cap.
   * @param imdbId - The film's IMDb id.
   * @returns How it ended; the row is written either way, so a caller only
   * needs the verdict for its step result.
   */
  public async enrichMovie(imdbId: string): Promise<EnrichVerdict> {
    const now = new Date().toISOString();
    const find = await this.client.findByImdb(imdbId);
    if (!find.ok) {
      await this.repo.recordMovieError(imdbId, find.raw, find.error, now);
      return 'error';
    }
    const movie = find.value.movie_results?.[0];
    if (!movie) {
      await this.repo.recordMovieNotFound(imdbId, find.raw, now);
      return 'not_found';
    }
    await this.repo.upsertFoundMovie(imdbId, movie, find.raw, now);

    const credits = await this.client.getMovieWithCredits(movie.id);
    await (credits.ok
      ? this.repo.updateMovieCredits(
          imdbId,
          credits.value,
          credits.raw,
          new Date().toISOString(),
        )
      : this.repo.recordCreditsError(
          imdbId,
          credits.raw,
          credits.error,
          new Date().toISOString(),
        ));
    return 'found';
  }

  /**
   * Re-parses the stored `/movie` responses into columns added after they were
   * fetched, so a new column never needs a re-fetch from TMDB.
   * @returns How many rows were updated.
   */
  public async backfillFromRawCredits(): Promise<number> {
    return this.repo.backfillFromRawCredits();
  }

  /**
   * Lists the people the catalog references that have not been fetched yet, or
   * whose prestige score is missing. Each id is one unit of work.
   * @param limit - The most ids to return.
   */
  public async listPendingPeopleIds(limit: number): Promise<number[]> {
    const wanted = await this.repo.collectReferencedPeople();
    if (wanted.size === 0) {
      return [];
    }
    const have = await this.repo.knownPeopleIds();
    const stale = await this.repo.stalePeopleIds();
    const todo = new Set<number>([...wanted].filter((id) => !have.has(id)));
    return [...todo.union(new Set(stale))].slice(0, limit);
  }

  /**
   * Fetches one person's filmography and stores their prestige score. Costs
   * one TMDB subrequest.
   * @param personId - TMDB's person id.
   * @returns True when stored, false when the fetch failed (nothing is written).
   */
  public async enrichPerson(personId: number): Promise<boolean> {
    const result = await this.client.getPersonWithCredits(personId);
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
   * Fetches the cast and directors of one film that are not stored yet. The
   * film references about six ids, deduplicated against people already held,
   * so one call costs a handful of subrequests at most.
   * @param imdbId - The film's IMDb id.
   * @returns How many people were newly stored.
   */
  public async enrichPeopleForMovie(imdbId: string): Promise<number> {
    const referenced = await this.repo.peopleIdsForMovie(imdbId);
    if (referenced.length === 0) {
      return 0;
    }
    const have = await this.repo.knownPeopleIds();
    const todo = referenced.filter((id) => !have.has(id));
    return todo.reduce<Promise<number>>(
      async (accP, id) =>
        (await accP) + ((await this.enrichPerson(id)) ? 1 : 0),
      Promise.resolve(0),
    );
  }

  /**
   * Rescores every film as the best prestige among its cast and directors.
   * Pure database work, no TMDB subrequests.
   * @returns How many films were rescored.
   */
  public async recomputeTalentScoresPublic(): Promise<number> {
    const inputs = await this.repo.movieTalentInputs();
    const prestige = await this.repo.peoplePrestigeMap();

    // eslint-disable-next-line functional/no-loop-statements -- scores are written one at a time, in order
    for (const row of inputs) {
      const ids = [row.cast_ids, row.director_ids]
        .filter((raw): raw is string => raw !== null)
        .flatMap((raw) => {
          try {
            return ID_LIST.parse(JSON.parse(raw));
          } catch {
            return [];
          }
        });
      const maxScore = ids.reduce((acc, id) => {
        const score = prestige.get(id);
        return score !== undefined && score > acc ? score : acc;
      }, 0);
      await this.repo.updateTalentScore(row.imdb_id, maxScore);
    }
    return inputs.length;
  }
}

/** The outcome of an OMDb sweep: how many films were tried and how each ended. */
export interface OmdbSweepResult {
  readonly scanned: number;
  readonly found: number;
  readonly notFound: number;
  readonly errored: number;
}

/**
 * Fills in OMDb ratings on `tmdb_movies` rows that lack them. It runs one film
 * at a time: OMDb's free tier allows far more requests than the scrape needs,
 * but the upstream is slow, so parallelism would only spend subrequest budget.
 */
export class OmdbService {
  public constructor(
    private readonly client: OmdbApi,
    private readonly repo: OmdbRepository,
  ) {}

  /**
   * Looks up and stores the ratings for one film.
   * @param imdbId - The film's IMDb id.
   * @returns The status that was stored.
   */
  public async enrichOne(imdbId: string): Promise<EnrichVerdict> {
    const result = OmdbOutcome.from(await this.client.fetchByImdb(imdbId));
    await this.repo.persist(imdbId, result, new Date().toISOString());
    return result.status;
  }

  /**
   * Enriches up to `limit` films that are still waiting for ratings. The
   * one-shot backfill endpoint uses it with a large limit, and the per-film
   * workflow path with `limit: 1`.
   * @param limit - The most films to try.
   */
  public async sweepPending(limit: number): Promise<OmdbSweepResult> {
    const pending = await this.repo.pending(limit);
    const statuses = await pending.reduce<Promise<readonly EnrichVerdict[]>>(
      async (done, imdbId) => [...(await done), await this.enrichOne(imdbId)],
      Promise.resolve([]),
    );
    const count = (wanted: string): number =>
      statuses.filter((status) => status === wanted).length;
    const found = count('found');
    const notFound = count('not_found');
    const errored = statuses.length - found - notFound;
    return { scanned: pending.length, found, notFound, errored };
  }
}
