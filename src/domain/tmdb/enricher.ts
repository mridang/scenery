import { z } from 'zod';

import type { TmdbClient, TmdbPersonResponse } from '@/domain/tmdb/client';
import type { TmdbRepository } from './repository';

/** The JSON array of TMDB ids stored in `cast_ids` / `director_ids`. */
const ID_LIST = z.array(z.number());

/** How much a person's credits weigh, and how many there are. */
interface PrestigeScore {
  readonly prestige: number;
  readonly totalCredits: number;
}

/**
 * TMDB enrichment, exposed as granular units of work — one unit per
 * public method — so a caller (a Workflow step, a queue consumer, or a
 * bounded synchronous loop) can run exactly as much as fits its own
 * subrequest budget and checkpoint between units:
 *
 *   - {@link ensureGenres} populates the genre dictionary,
 *   - {@link enrichMovie} resolves one movie (/find then /movie credits),
 *   - {@link enrichPerson} fetches one person's prestige,
 *   - {@link backfillFromRawCredits} fills columns from cached responses,
 *   - {@link recomputeTalentScoresPublic} rescores every movie (pure DB).
 *
 * Every method is idempotent: re-running after a partial failure simply
 * picks up whatever is still pending.
 * @public
 */
export class TmdbEnricher {
  public constructor(
    private readonly client: TmdbClient,
    private readonly repo: TmdbRepository,
  ) {}

  /** Public hook so callers can refresh the genre table directly. */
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

  /** Populate the genre dictionary if empty. Idempotent. @public */
  public async ensureGenres(): Promise<void> {
    if ((await this.repo.countGenres()) === 0) {
      await this.refreshGenres();
    }
  }

  /**
   * IMDb ids that still need a /find lookup (never fetched, or a prior
   * attempt errored). Each is one unit of work.
   * @public
   */
  public async listPendingMovieIds(limit: number): Promise<string[]> {
    return this.repo.pendingMovieIds(limit);
  }

  /**
   * Fully enrich ONE movie: /find then /movie credits. At most two TMDB
   * subrequests — safely under any per-invocation cap.
   * @returns A short verdict for the step result.
   * @public
   */
  public async enrichMovie(
    imdbId: string,
  ): Promise<'found' | 'not_found' | 'error'> {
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

  /** Re-parse cached /movie responses into later-added columns. @public */
  public async backfillFromRawCredits(): Promise<number> {
    return this.repo.backfillFromRawCredits();
  }

  /**
   * Person ids referenced by the catalog that we haven't fetched yet (or
   * whose prestige score is missing). Each is one unit of work.
   * @public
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
   * Fetch ONE person's filmography and store their prestige score. One
   * TMDB subrequest.
   * @returns true on success, false on fetch error.
   * @public
   */
  public async enrichPerson(personId: number): Promise<boolean> {
    const result = await this.client.getPersonWithCredits(personId);
    if (!result.ok) {
      return false;
    }
    const { prestige, totalCredits } = this.computePrestige(result.value);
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
   * Enrich the cast + director of ONE movie that we haven't fetched yet.
   * Bounded by the movie's ~6 referenced ids (deduped against people we
   * already have), so a single call is a handful of TMDB subrequests at
   * most.
   * @returns how many people were newly fetched.
   * @public
   */
  public async enrichPeopleForMovie(imdbId: string): Promise<number> {
    const referenced = await this.repo.peopleIdsForMovie(imdbId);
    if (referenced.length === 0) {
      return 0;
    }
    const have = await this.repo.knownPeopleIds();
    const todo = referenced.filter((id) => !have.has(id));
    // Sequential, immutable accumulation of the success count.
    return todo.reduce<Promise<number>>(
      async (accP, id) =>
        (await accP) + ((await this.enrichPerson(id)) ? 1 : 0),
      Promise.resolve(0),
    );
  }

  /** Recompute talent_score for every movie. Pure DB, no subrequests. @public */
  public async recomputeTalentScoresPublic(): Promise<number> {
    return this.recomputeTalentScores();
  }

  private computePrestige(person: TmdbPersonResponse): PrestigeScore {
    const cast = person.movie_credits?.cast ?? [];
    const crew = (person.movie_credits?.crew ?? []).filter(
      (credit) => credit.job === 'Director',
    );
    const totalVotes = [...cast, ...crew].reduce(
      (sum, credit) => sum + (credit.vote_count ?? 0),
      0,
    );
    return {
      prestige: Math.log10(totalVotes + 1),
      totalCredits: cast.length + crew.length,
    };
  }

  private async recomputeTalentScores(): Promise<number> {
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
