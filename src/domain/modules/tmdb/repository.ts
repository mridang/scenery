/**
 * @packageDocumentation
 *
 * Database access for the tmdb module: {@link TmdbRepository} owns the film
 * rows, and {@link OmdbRepository} reads and writes the OMDb rating columns
 * that live on the same `tmdb_movies` rows.
 *
 * The module is allowed to run past 200 lines here: the two classes share one
 * table, and the ratings columns cannot move to another module without a
 * schema change.
 */

import { and, eq, isNotNull, isNull, lte, or, sql } from 'drizzle-orm';

import { MovieCredits, PersonIds, RefreshSchedule } from './model';
import { tmdbMovies } from './schema';
import type { Database } from '@/lib/cloudflare';
import type {
  DueFilm,
  RatingsRecord,
  TmdbFindMovie,
  TmdbMovieResponse,
} from './model';

const FOUR_DIGIT_YEAR_PREFIX = /^\d{4}/u;

/** Found films that credit someone: the rows whose talent can be scored. */
const HAS_PEOPLE = and(
  eq(tmdbMovies.status, 'found'),
  or(isNotNull(tmdbMovies.cast_ids), isNotNull(tmdbMovies.director_ids)),
);

/** Reads and writes `tmdb_movies` so the service never sees the schema. */
export class TmdbRepository {
  /** @param db - The Drizzle client the rows are read from and written to. */
  public constructor(private readonly db: Database) {}

  /**
   * Stores an HTTP error on the film's row, replacing any earlier outcome.
   * @param imdbId - The film's IMDb id.
   * @param raw - The raw response body.
   * @param errorMessage - What went wrong.
   * @param now - The fetch time as an ISO string.
   */
  public async recordMovieError(
    imdbId: string,
    raw: string,
    errorMessage: string,
    now: string,
  ): Promise<void> {
    const values = {
      status: 'error' as const,
      raw_response: raw,
      fetched_at: now,
      error: errorMessage,
    };
    await this.db
      .insert(tmdbMovies)
      .values({ imdb_id: imdbId, ...values })
      .onConflictDoUpdate({ target: tmdbMovies.imdb_id, set: values });
  }

  /**
   * Stores a "TMDB does not know this film" verdict on the film's row.
   * @param imdbId - The film's IMDb id.
   * @param raw - The raw response body.
   * @param now - The fetch time as an ISO string.
   */
  public async recordMovieNotFound(
    imdbId: string,
    raw: string,
    now: string,
  ): Promise<void> {
    const values = {
      status: 'not_found' as const,
      raw_response: raw,
      fetched_at: now,
    };
    await this.db
      .insert(tmdbMovies)
      .values({ imdb_id: imdbId, ...values })
      .onConflictDoUpdate({ target: tmdbMovies.imdb_id, set: values });
  }

  /**
   * Stores a successful `/find` lookup and clears any earlier error.
   * @param imdbId - The film's IMDb id.
   * @param movie - The first `/find` result.
   * @param raw - The raw response body.
   * @param now - The fetch time as an ISO string.
   */
  public async upsertFoundMovie(
    imdbId: string,
    movie: TmdbFindMovie,
    raw: string,
    now: string,
  ): Promise<void> {
    const year =
      movie.release_date !== undefined &&
      FOUR_DIGIT_YEAR_PREFIX.test(movie.release_date)
        ? Number(movie.release_date.slice(0, 4))
        : null;
    const values = {
      tmdb_id: movie.id,
      status: 'found' as const,
      title: movie.title ?? null,
      original_title: movie.original_title ?? null,
      release_date: movie.release_date ?? null,
      release_year: year,
      overview: movie.overview ?? null,
      poster_path: movie.poster_path ?? null,
      backdrop_path: movie.backdrop_path ?? null,
      genre_ids: JSON.stringify(movie.genre_ids ?? []),
      popularity: movie.popularity ?? null,
      vote_average: movie.vote_average ?? null,
      vote_count: movie.vote_count ?? null,
      raw_response: raw,
      fetched_at: now,
      refresh_due_at: RefreshSchedule.next(
        new Date(now),
        movie.release_date ?? null,
        true,
      ),
    };
    await this.db
      .insert(tmdbMovies)
      .values({ imdb_id: imdbId, ...values })
      .onConflictDoUpdate({
        target: tmdbMovies.imdb_id,
        set: { ...values, error: null },
      });
  }

  /**
   * Stores the `/movie` payload: runtime, budget, revenue, language, the
   * credit columns and the raw response.
   * @param imdbId - The film's IMDb id.
   * @param movie - The parsed `/movie` response.
   * @param raw - The raw response body, kept so columns can be backfilled.
   * @param now - The fetch time as an ISO string.
   */
  public async updateMovieCredits(
    imdbId: string,
    movie: TmdbMovieResponse,
    raw: string,
    now: string,
  ): Promise<void> {
    await this.db
      .update(tmdbMovies)
      .set({
        runtime: movie.runtime ?? null,
        budget: movie.budget ?? null,
        revenue: movie.revenue ?? null,
        original_language: movie.original_language ?? null,
        ...MovieCredits.columns(movie),
        raw_credits: raw,
        credits_fetched_at: now,
      })
      .where(eq(tmdbMovies.imdb_id, imdbId));
  }

  /**
   * Records a failed credits fetch without touching the rest of the row, so a
   * film that was found stays found.
   * @param imdbId - The film's IMDb id.
   * @param raw - The raw response body.
   * @param errorMessage - What went wrong.
   * @param now - The fetch time as an ISO string.
   */
  public async recordCreditsError(
    imdbId: string,
    raw: string,
    errorMessage: string,
    now: string,
  ): Promise<void> {
    await this.db
      .update(tmdbMovies)
      .set({ raw_credits: raw, credits_fetched_at: now, error: errorMessage })
      .where(eq(tmdbMovies.imdb_id, imdbId));
  }

  /**
   * Lists the stored `/movie` bodies of found films that still lack a column
   * added by a later migration.
   * @returns Each film's IMDb id with its raw credits text.
   */
  public async unfilledCredits(): Promise<
    readonly { imdb_id: string; raw_credits: string }[]
  > {
    const stored = await this.db
      .select({
        imdb_id: tmdbMovies.imdb_id,
        raw_credits: tmdbMovies.raw_credits,
      })
      .from(tmdbMovies)
      .where(
        and(
          eq(tmdbMovies.status, 'found'),
          isNotNull(tmdbMovies.raw_credits),
          or(
            isNull(tmdbMovies.budget),
            isNull(tmdbMovies.cast_ids),
            isNull(tmdbMovies.production_companies),
            isNull(tmdbMovies.original_language),
          ),
        ),
      );
    return stored.flatMap((row) =>
      row.raw_credits === null
        ? []
        : [{ imdb_id: row.imdb_id, raw_credits: row.raw_credits }],
    );
  }

  /**
   * Fills the columns a later migration added from a film's stored `/movie`
   * response, never overwriting a value that is already there.
   * @param imdbId - The film's IMDb id.
   * @param movie - The parsed stored response.
   */
  public async fillMissingColumns(
    imdbId: string,
    movie: TmdbMovieResponse,
  ): Promise<void> {
    const columns = MovieCredits.columns(movie);
    await this.db
      .update(tmdbMovies)
      .set({
        budget: movie.budget ?? null,
        revenue: movie.revenue ?? null,
        original_language: sql`COALESCE(original_language, ${movie.original_language ?? null})`,
        cast_ids: sql`COALESCE(cast_ids, ${columns.cast_ids})`,
        director_ids: sql`COALESCE(director_ids, ${columns.director_ids})`,
        production_companies: sql`COALESCE(production_companies, ${columns.production_companies})`,
      })
      .where(eq(tmdbMovies.imdb_id, imdbId));
  }

  /**
   * The films due a refresh, the longest overdue first. The daily job reads it
   * once; `tmdb_movies_refresh_due_idx` serves the filter and the order, so it
   * reads only the rows it returns.
   * @param nowIso - The current time as an ISO string.
   * @param limit - The most films to return.
   */
  public async dueForRefresh(
    nowIso: string,
    limit: number,
  ): Promise<readonly DueFilm[]> {
    const rows = await this.db
      .select({
        imdbId: tmdbMovies.imdb_id,
        tmdbId: tmdbMovies.tmdb_id,
        releaseDate: tmdbMovies.release_date,
      })
      .from(tmdbMovies)
      .where(
        and(
          // The literal lets SQLite match the partial index.
          sql`${tmdbMovies.refresh_due_at} IS NOT NULL`,
          lte(tmdbMovies.refresh_due_at, nowIso),
        ),
      )
      .orderBy(tmdbMovies.refresh_due_at)
      .limit(limit);
    return rows.flatMap(({ tmdbId, ...row }) =>
      tmdbId === null ? [] : [{ ...row, tmdbId }],
    );
  }

  /**
   * Stores the figures of a fresh `/movie` response. A figure TMDB leaves out,
   * or a zero budget, revenue or runtime, keeps the stored value.
   * @param imdbId - The film's IMDb id.
   * @param movie - The parsed `/movie` response.
   */
  public async updateFigures(
    imdbId: string,
    movie: TmdbMovieResponse,
  ): Promise<void> {
    const figures = {
      release_date: movie.release_date === '' ? undefined : movie.release_date,
      popularity: movie.popularity,
      vote_average: movie.vote_average,
      vote_count: movie.vote_count,
      runtime: movie.runtime === 0 ? undefined : (movie.runtime ?? undefined),
      budget: movie.budget === 0 ? undefined : (movie.budget ?? undefined),
      revenue: movie.revenue === 0 ? undefined : (movie.revenue ?? undefined),
    };
    // Drizzle refuses an update that sets nothing.
    if (Object.values(figures).every((value) => value === undefined)) {
      return;
    }
    await this.db
      .update(tmdbMovies)
      .set(figures)
      .where(eq(tmdbMovies.imdb_id, imdbId));
  }

  /**
   * @param imdbId - The film's IMDb id.
   * @param dueAt - When to refresh it next, or null when it is finished.
   */
  public async scheduleRefresh(
    imdbId: string,
    dueAt: string | null,
  ): Promise<void> {
    await this.db
      .update(tmdbMovies)
      .set({ refresh_due_at: dueAt })
      .where(eq(tmdbMovies.imdb_id, imdbId));
  }

  /**
   * The title and year of one film that has no critics score, read by primary
   * key.
   * @param imdbId - The film's IMDb id.
   * @returns Nothing when the film has a score or lacks a title or year.
   */
  public async withoutCriticScore(
    imdbId: string,
  ): Promise<{ title: string; releaseYear: number } | undefined> {
    const row = await this.db
      .select({
        title: tmdbMovies.title,
        releaseYear: tmdbMovies.release_year,
      })
      .from(tmdbMovies)
      .where(and(eq(tmdbMovies.imdb_id, imdbId), isNull(tmdbMovies.rt_score)))
      .get();
    return row?.title && row.releaseYear
      ? { title: row.title, releaseYear: row.releaseYear }
      : undefined;
  }

  /**
   * @param imdbId - The film's IMDb id.
   * @param score - The critics score, 0 to 100.
   */
  public async updateCriticScore(imdbId: string, score: number): Promise<void> {
    await this.db
      .update(tmdbMovies)
      .set({ rt_score: score })
      .where(eq(tmdbMovies.imdb_id, imdbId));
  }

  /** Every person id credited on any found film. */
  public async referencedPeople(): Promise<Set<number>> {
    const rows = await this.movieTalentInputs();
    return new Set<number>(
      rows.flatMap((row) => PersonIds.parse(row.cast_ids, row.director_ids)),
    );
  }

  /**
   * The person ids credited on one film.
   * @param imdbId - The film's IMDb id.
   * @returns The ids without duplicates, empty for an unknown film.
   */
  public async peopleIdsForMovie(imdbId: string): Promise<number[]> {
    const row = await this.db
      .select({
        cast_ids: tmdbMovies.cast_ids,
        director_ids: tmdbMovies.director_ids,
      })
      .from(tmdbMovies)
      .where(eq(tmdbMovies.imdb_id, imdbId))
      .get();
    return row
      ? [...new Set<number>(PersonIds.parse(row.cast_ids, row.director_ids))]
      : [];
  }

  /** Found films with the JSON id lists of their people, which talent scoring reads. */
  public async movieTalentInputs(): Promise<
    { imdb_id: string; cast_ids: string | null; director_ids: string | null }[]
  > {
    return this.db
      .select({
        imdb_id: tmdbMovies.imdb_id,
        cast_ids: tmdbMovies.cast_ids,
        director_ids: tmdbMovies.director_ids,
      })
      .from(tmdbMovies)
      .where(HAS_PEOPLE);
  }

  /**
   * Stores a film's talent score.
   * @param imdbId - The film's IMDb id.
   * @param score - The best prestige among its people.
   */
  public async updateTalentScore(imdbId: string, score: number): Promise<void> {
    await this.db
      .update(tmdbMovies)
      .set({ talent_score: score })
      .where(eq(tmdbMovies.imdb_id, imdbId));
  }
}

/**
 * Reads and writes the OMDb columns on `tmdb_movies`. They sit on the TMDB row
 * so the catalog view picks the ratings up without a join.
 */
export class OmdbRepository {
  /** @param db - The Drizzle client the rows are read from and written to. */
  public constructor(private readonly db: Database) {}

  /**
   * Lists the films that still need an OMDb lookup: TMDB found them (so the
   * IMDb id is real) and `omdb_status` is empty or `error`, since an errored
   * row is worth retrying.
   * @param limit - The most ids to return.
   */
  public async pending(limit: number): Promise<readonly string[]> {
    const rows = await this.db
      .select({ imdb_id: tmdbMovies.imdb_id })
      .from(tmdbMovies)
      .where(
        and(
          eq(tmdbMovies.status, 'found'),
          // The literal (not a bound value) lets SQLite match the partial index tmdb_movies_omdb_pending_idx.
          or(
            isNull(tmdbMovies.omdb_status),
            sql`${tmdbMovies.omdb_status} = 'error'`,
          ),
        ),
      )
      .limit(limit);
    return rows.map((row) => row.imdb_id);
  }

  /**
   * Stores a later OMDb answer over an earlier one. A score the new answer
   * lacks keeps its stored value, so a refresh never erases one.
   * @param imdbId - The film's IMDb id.
   * @param result - An answer in which OMDb knew the film.
   * @param nowIso - The fetch time as an ISO string.
   */
  public async merge(
    imdbId: string,
    result: RatingsRecord,
    nowIso: string,
  ): Promise<void> {
    await this.db
      .update(tmdbMovies)
      .set({
        omdb_status: result.status,
        omdb_fetched_at: nowIso,
        omdb_raw: result.raw,
        imdb_rating: result.ratings?.imdb_rating ?? undefined,
        imdb_votes: result.ratings?.imdb_votes ?? undefined,
        metacritic_score: result.ratings?.metacritic_score ?? undefined,
        rt_score: result.ratings?.rt_score ?? undefined,
      })
      .where(eq(tmdbMovies.imdb_id, imdbId));
  }

  /**
   * Stores one enrichment outcome on the film's row, overwriting any earlier one.
   * @param imdbId - The film's IMDb id.
   * @param result - The outcome, with null ratings when OMDb had none.
   * @param nowIso - The fetch time as an ISO string.
   */
  public async persist(
    imdbId: string,
    result: RatingsRecord,
    nowIso: string,
  ): Promise<void> {
    await this.db
      .update(tmdbMovies)
      .set({
        omdb_status: result.status,
        omdb_fetched_at: nowIso,
        omdb_raw: result.raw,
        imdb_rating: result.ratings?.imdb_rating ?? null,
        imdb_votes: result.ratings?.imdb_votes ?? null,
        metacritic_score: result.ratings?.metacritic_score ?? null,
        rt_score: result.ratings?.rt_score ?? null,
      })
      .where(eq(tmdbMovies.imdb_id, imdbId));
  }
}
