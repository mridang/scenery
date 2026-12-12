/**
 * @packageDocumentation
 *
 * Database access for the tmdb module: {@link TmdbRepository} owns the genre,
 * film and people rows, and {@link OmdbRepository} reads and writes the OMDb
 * rating columns that live on the same `tmdb_movies` rows.
 */

import { and, eq, isNotNull, isNull, or, sql } from 'drizzle-orm';
import { z } from 'zod';

import { TmdbMovieResponseSchema } from './model';
import { tmdbGenres, tmdbMovies, tmdbPeople } from './schema';
import type { Database } from '@/lib/cloudflare';
import type {
  OmdbEnrichResult,
  TmdbCastEntry,
  TmdbCrewEntry,
  TmdbFindMovie,
  TmdbGenre,
  TmdbMovieResponse,
  TmdbPersonResponse,
} from './model';

const FOUR_DIGIT_YEAR_PREFIX = /^\d{4}/u;

/** The JSON array of TMDB ids stored in `cast_ids` / `director_ids`. */
const ID_LIST = z.array(z.number());

/**
 * Database access for TMDB enrichment. The enricher orchestrates calls
 * against this class; the underlying schema is invisible to it.
 * @public
 */
export class TmdbRepository {
  public constructor(private readonly db: Database) {}

  /** Number of rows currently in {@link tmdb_genres}. */
  public async countGenres(): Promise<number> {
    const row = await this.db
      .select({ n: sql<number>`COUNT(*)` })
      .from(tmdbGenres)
      .get();
    return row?.n ?? 0;
  }

  /** Upsert one TMDB genre. */
  public async upsertGenre(genre: TmdbGenre): Promise<void> {
    await this.db
      .insert(tmdbGenres)
      .values({ id: genre.id, name: genre.name })
      .onConflictDoUpdate({
        target: tmdbGenres.id,
        set: { name: genre.name },
      });
  }

  /** Imdb ids already found but missing credit data. */
  public async pendingCreditIds(
    limit: number,
  ): Promise<{ imdb_id: string; tmdb_id: number }[]> {
    const rows = await this.db
      .select({ imdb_id: tmdbMovies.imdb_id, tmdb_id: tmdbMovies.tmdb_id })
      .from(tmdbMovies)
      .where(
        and(
          eq(tmdbMovies.status, 'found'),
          isNotNull(tmdbMovies.tmdb_id),
          isNull(tmdbMovies.credits_fetched_at),
        ),
      )
      .limit(limit);
    return rows.flatMap((row) =>
      row.tmdb_id === null
        ? []
        : [{ imdb_id: row.imdb_id, tmdb_id: row.tmdb_id }],
    );
  }

  /** Persist an HTTP error against a movie's tmdb_movies row. */
  public async recordMovieError(
    imdbId: string,
    raw: string,
    errorMessage: string,
    now: string,
  ): Promise<void> {
    await this.db
      .insert(tmdbMovies)
      .values({
        imdb_id: imdbId,
        status: 'error',
        raw_response: raw,
        fetched_at: now,
        error: errorMessage,
      })
      .onConflictDoUpdate({
        target: tmdbMovies.imdb_id,
        set: {
          status: 'error',
          raw_response: raw,
          fetched_at: now,
          error: errorMessage,
        },
      });
  }

  /** Persist a 'not_found' verdict against a movie's tmdb_movies row. */
  public async recordMovieNotFound(
    imdbId: string,
    raw: string,
    now: string,
  ): Promise<void> {
    await this.db
      .insert(tmdbMovies)
      .values({
        imdb_id: imdbId,
        status: 'not_found',
        raw_response: raw,
        fetched_at: now,
      })
      .onConflictDoUpdate({
        target: tmdbMovies.imdb_id,
        set: {
          status: 'not_found',
          raw_response: raw,
          fetched_at: now,
        },
      });
  }

  /** Persist a successful /find lookup. */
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
   * Persist the movie+credits payload (runtime, budget, language,
   * production companies, director, top cast, plus the raw response).
   */
  public async updateMovieCredits(
    imdbId: string,
    movie: TmdbMovieResponse,
    raw: string,
    now: string,
  ): Promise<void> {
    const crew = movie.credits?.crew ?? [];
    const cast = (movie.credits?.cast ?? []).slice(0, 5);
    const directorRows: readonly TmdbCrewEntry[] = crew.filter(
      (member) => member.job === 'Director',
    );
    const directors = directorRows.flatMap((member) =>
      member.name ? [member.name] : [],
    );
    const directorIds = directorRows.flatMap((member) =>
      typeof member.id === 'number' ? [member.id] : [],
    );
    const castIds = cast.flatMap((member: TmdbCastEntry) =>
      typeof member.id === 'number' ? [member.id] : [],
    );
    const companies = (movie.production_companies ?? [])
      .filter((company) => company.id !== undefined)
      .map((company) => ({ id: company.id, name: company.name }));

    await this.db
      .update(tmdbMovies)
      .set({
        runtime: movie.runtime ?? null,
        budget: movie.budget ?? null,
        revenue: movie.revenue ?? null,
        original_language: movie.original_language ?? null,
        director: directors.length > 0 ? directors.join(', ') : null,
        top_cast:
          cast.length > 0
            ? JSON.stringify(
                cast.map((member: TmdbCastEntry) => ({
                  name: member.name,
                  character: member.character,
                })),
              )
            : null,
        cast_ids: castIds.length > 0 ? JSON.stringify(castIds) : null,
        director_ids:
          directorIds.length > 0 ? JSON.stringify(directorIds) : null,
        production_companies:
          companies.length > 0 ? JSON.stringify(companies) : null,
        raw_credits: raw,
        credits_fetched_at: now,
      })
      .where(eq(tmdbMovies.imdb_id, imdbId));
  }

  /** Record a credits-fetch error without overwriting a prior good row. */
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
   * Re-parses already-stored /movie responses to populate columns that
   * were added in later migrations (budget/revenue, cast_ids,
   * director_ids, production_companies, original_language). No network.
   */
  public async backfillFromRawCredits(): Promise<number> {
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
    const rows = stored.flatMap((row) =>
      row.raw_credits === null
        ? []
        : [{ imdb_id: row.imdb_id, raw_credits: row.raw_credits }],
    );

    return rows.reduce<Promise<number>>(async (accP, row) => {
      const updated = await accP;
      try {
        const json = TmdbMovieResponseSchema.parse(JSON.parse(row.raw_credits));
        const crew = json.credits?.crew ?? [];
        const cast = (json.credits?.cast ?? []).slice(0, 5);
        const directorIds = crew
          .filter((member) => member.job === 'Director')
          .map((member) => member.id)
          .filter((id): id is number => typeof id === 'number');
        const castIds = cast
          .map((member: TmdbCastEntry) => member.id)
          .filter((id): id is number => typeof id === 'number');
        const companies = (json.production_companies ?? [])
          .filter((company) => company.id !== undefined)
          .map((company) => ({ id: company.id, name: company.name }));
        await this.db
          .update(tmdbMovies)
          .set({
            budget: json.budget ?? null,
            revenue: json.revenue ?? null,
            original_language: sql`COALESCE(original_language, ${json.original_language ?? null})`,
            cast_ids: sql`COALESCE(cast_ids, ${castIds.length > 0 ? JSON.stringify(castIds) : null})`,
            director_ids: sql`COALESCE(director_ids, ${directorIds.length > 0 ? JSON.stringify(directorIds) : null})`,
            production_companies: sql`COALESCE(production_companies, ${companies.length > 0 ? JSON.stringify(companies) : null})`,
          })
          .where(eq(tmdbMovies.imdb_id, row.imdb_id));
        return updated + 1;
      } catch {
        /* skip malformed rows */
        return updated;
      }
    }, Promise.resolve(0));
  }

  /** Collect cast+director ids referenced by any successful movie. */
  public async collectReferencedPeople(): Promise<Set<number>> {
    const rows = await this.db
      .select({
        cast_ids: tmdbMovies.cast_ids,
        director_ids: tmdbMovies.director_ids,
      })
      .from(tmdbMovies)
      .where(
        and(
          eq(tmdbMovies.status, 'found'),
          or(
            isNotNull(tmdbMovies.cast_ids),
            isNotNull(tmdbMovies.director_ids),
          ),
        ),
      );
    const ids = rows.flatMap((row) =>
      [row.cast_ids, row.director_ids]
        .filter((raw): raw is string => raw !== null)
        .flatMap((raw) => {
          try {
            return ID_LIST.parse(JSON.parse(raw));
          } catch {
            return [];
          }
        }),
    );
    return new Set<number>(ids);
  }

  /** Cast + director ids referenced by ONE movie (deduped). */
  public async peopleIdsForMovie(imdbId: string): Promise<number[]> {
    const row = await this.db
      .select({
        cast_ids: tmdbMovies.cast_ids,
        director_ids: tmdbMovies.director_ids,
      })
      .from(tmdbMovies)
      .where(eq(tmdbMovies.imdb_id, imdbId))
      .get();
    if (!row) {
      return [];
    }
    const ids = [row.cast_ids, row.director_ids]
      .filter((raw): raw is string => raw !== null)
      .flatMap((raw) => {
        try {
          return ID_LIST.parse(JSON.parse(raw));
        } catch {
          return [];
        }
      });
    return [...new Set<number>(ids)];
  }

  /** Ids in tmdb_people. */
  public async knownPeopleIds(): Promise<Set<number>> {
    const rows = await this.db.select({ id: tmdbPeople.id }).from(tmdbPeople);
    return new Set<number>(rows.map((row) => row.id));
  }

  /** People still missing a prestige_score — covers the migration backfill. */
  public async stalePeopleIds(): Promise<Set<number>> {
    const rows = await this.db
      .select({ id: tmdbPeople.id })
      .from(tmdbPeople)
      .where(isNull(tmdbPeople.prestige_score));
    return new Set<number>(rows.map((row) => row.id));
  }

  /** Persist a person row with their computed prestige score. */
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

  /** Movies + their person id arrays. Used to recompute talent_score. */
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
      .where(
        and(
          eq(tmdbMovies.status, 'found'),
          or(
            isNotNull(tmdbMovies.cast_ids),
            isNotNull(tmdbMovies.director_ids),
          ),
        ),
      );
  }

  /** Map person_id → max(prestige_score, popularity) for scoring. */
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

  /** Write a movie's computed talent_score. */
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
   * Stores one enrichment outcome on the film's row, overwriting any earlier one.
   * @param imdbId - The film's IMDb id.
   * @param result - The outcome, with null ratings when OMDb had none.
   * @param nowIso - The fetch time as an ISO string.
   */
  public async persist(
    imdbId: string,
    result: OmdbEnrichResult,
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
