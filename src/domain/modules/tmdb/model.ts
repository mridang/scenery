/**
 * @packageDocumentation
 *
 * What the tmdb module knows: how a TMDB lookup ended, the shapes of the TMDB
 * and OMDb responses the repository and service parse, and the two small
 * calculations that turn those shapes into numbers (a person's prestige and an
 * OMDb outcome). The HTTP adapters import these schemas so they validate
 * exactly what the module expects.
 */

import { z } from 'zod';

import type { ApiModel, Result } from '@/domain/http/client';

/** The three ways a TMDB enrichment can end. "pending" means no row exists, so it is not a value. */
export const TMDB_STATUSES = ['found', 'not_found', 'error'] as const;

/** One of {@link TMDB_STATUSES}. */
export type TmdbStatus = (typeof TMDB_STATUSES)[number];

/** One genre row as TMDB's `/genre/movie/list` returns it. */
export const TmdbGenreSchema = z.object({ id: z.number(), name: z.string() });
/** A parsed {@link TmdbGenreSchema}. */
export type TmdbGenre = z.infer<typeof TmdbGenreSchema> & ApiModel;

/** The body of `/genre/movie/list`. */
export const TmdbGenresResponseSchema = z.object({
  genres: z.array(TmdbGenreSchema).optional(),
});
/** A parsed {@link TmdbGenresResponseSchema}. */
export type TmdbGenresResponse = z.infer<typeof TmdbGenresResponseSchema> &
  ApiModel;

/** The movie-level fields kept from TMDB's `/find` endpoint. */
export const TmdbFindMovieSchema = z.object({
  id: z.number(),
  title: z.string().optional(),
  original_title: z.string().optional(),
  release_date: z.string().optional(),
  overview: z.string().optional(),
  poster_path: z.string().nullable().optional(),
  backdrop_path: z.string().nullable().optional(),
  genre_ids: z.array(z.number()).optional(),
  popularity: z.number().optional(),
  vote_average: z.number().optional(),
  vote_count: z.number().optional(),
});
/** A parsed {@link TmdbFindMovieSchema}. */
export type TmdbFindMovie = z.infer<typeof TmdbFindMovieSchema> & ApiModel;

/** The body of `/find/{imdb_id}?external_source=imdb_id`. */
export const TmdbFindResponseSchema = z.object({
  movie_results: z.array(TmdbFindMovieSchema).optional(),
});
/** A parsed {@link TmdbFindResponseSchema}. */
export type TmdbFindResponse = z.infer<typeof TmdbFindResponseSchema> &
  ApiModel;

/** A cast entry from `/movie/{id}?append_to_response=credits`. */
export const TmdbCastEntrySchema = z.object({
  id: z.number().optional(),
  name: z.string().optional(),
  character: z.string().optional(),
});
/** A parsed {@link TmdbCastEntrySchema}. */
export type TmdbCastEntry = z.infer<typeof TmdbCastEntrySchema> & ApiModel;

/** A crew entry from `/movie/{id}?append_to_response=credits`. */
export const TmdbCrewEntrySchema = z.object({
  id: z.number().optional(),
  job: z.string().optional(),
  name: z.string().optional(),
});
/** A parsed {@link TmdbCrewEntrySchema}. */
export type TmdbCrewEntry = z.infer<typeof TmdbCrewEntrySchema> & ApiModel;

/** A production company entry on a movie response. */
export const TmdbCompanySchema = z.object({
  id: z.number().optional(),
  name: z.string().optional(),
});
/** A parsed {@link TmdbCompanySchema}. */
export type TmdbCompany = z.infer<typeof TmdbCompanySchema> & ApiModel;

/** The subset of `/movie/{id}?append_to_response=credits` that gets stored. */
export const TmdbMovieResponseSchema = z.object({
  runtime: z.number().nullable().optional(),
  budget: z.number().nullable().optional(),
  revenue: z.number().nullable().optional(),
  original_language: z.string().nullable().optional(),
  production_companies: z.array(TmdbCompanySchema).optional(),
  credits: z
    .object({
      cast: z.array(TmdbCastEntrySchema).optional(),
      crew: z.array(TmdbCrewEntrySchema).optional(),
    })
    .optional(),
});
/** A parsed {@link TmdbMovieResponseSchema}. */
export type TmdbMovieResponse = z.infer<typeof TmdbMovieResponseSchema> &
  ApiModel;

/** The subset of `/person/{id}?append_to_response=movie_credits` that gets stored. */
export const TmdbPersonResponseSchema = z.object({
  id: z.number().optional(),
  name: z.string().optional(),
  popularity: z.number().optional(),
  known_for_department: z.string().optional(),
  movie_credits: z
    .object({
      cast: z
        .array(
          z.object({
            id: z.number().optional(),
            vote_count: z.number().optional(),
          }),
        )
        .optional(),
      crew: z
        .array(
          z.object({
            id: z.number().optional(),
            job: z.string().optional(),
            vote_count: z.number().optional(),
          }),
        )
        .optional(),
    })
    .optional(),
});
/** A parsed {@link TmdbPersonResponseSchema}. */
export type TmdbPersonResponse = z.infer<typeof TmdbPersonResponseSchema> &
  ApiModel;

/** The four scores kept from OMDb, already turned into numbers (null when OMDb has none). */
export interface OmdbRatings {
  readonly imdb_rating: number | null;
  readonly imdb_votes: number | null;
  readonly metacritic_score: number | null;
  readonly rt_score: number | null;
}

/**
 * Turns the strings OMDb uses for scores into numbers. It exists so the
 * response schema stays a single expression and the "N/A" handling lives in
 * one place.
 */
export class OmdbScores {
  /**
   * Parses a decimal score such as "8.5".
   * @returns The number, or null for "N/A", a missing value or garbage.
   */
  public static float(input: string | undefined): number | null {
    if (input === undefined || input === 'N/A') {
      return null;
    }
    const value = Number.parseFloat(input);
    return Number.isFinite(value) ? value : null;
  }

  /**
   * Parses a whole-number score after stripping everything but digits and
   * minus signs, so "1,234" and "85%" both work.
   * @returns The integer, or null for "N/A", a missing value or garbage.
   */
  public static int(input: string | undefined): number | null {
    if (input === undefined || input === 'N/A') {
      return null;
    }
    const value = Number.parseInt(input.replaceAll(/[^0-9-]/gu, ''), 10);
    return Number.isFinite(value) ? value : null;
  }
}

/**
 * OMDb's `?i=` response with its stringly-typed scores coerced to numbers, so
 * neither the adapter nor the service sees "8.5", "1,234", "85%" or "N/A".
 */
export const OmdbResponseSchema = z
  .object({
    Response: z.string().optional(),
    Error: z.string().optional(),
    imdbRating: z.string().optional(),
    imdbVotes: z.string().optional(),
    Metascore: z.string().optional(),
    Ratings: z
      .array(z.object({ Source: z.string(), Value: z.string() }))
      .optional(),
  })
  .transform((body) => ({
    response: body.Response,
    error: body.Error ?? null,
    ratings: {
      imdb_rating: OmdbScores.float(body.imdbRating),
      imdb_votes: OmdbScores.int(body.imdbVotes),
      metacritic_score: OmdbScores.int(body.Metascore),
      rt_score: OmdbScores.int(
        body.Ratings?.find((entry) => entry.Source === 'Rotten Tomatoes')
          ?.Value,
      ),
    } satisfies OmdbRatings,
  }));
/** A parsed {@link OmdbResponseSchema}. */
export type OmdbResponse = z.infer<typeof OmdbResponseSchema> & ApiModel;

/** How one enrichment ended, for TMDB and OMDb alike. */
export type EnrichVerdict = 'found' | 'not_found' | 'error';

/** One OMDb enrichment outcome as the repository persists it. */
export interface OmdbEnrichResult {
  readonly status: EnrichVerdict;
  readonly ratings: OmdbRatings | null;
  readonly raw: string;
  readonly error: string | null;
}

/** How much a person's credits weigh, and how many credits there are. */
export interface PrestigeScore {
  readonly prestige: number;
  readonly totalCredits: number;
}

/** Scores a person from their TMDB filmography. */
export class Prestige {
  /**
   * Weighs a person by the votes on every film they acted in or directed, on a
   * log scale so a handful of blockbusters does not drown out a long career.
   * @param person - The person response with `movie_credits` appended.
   * @returns The log10 prestige and the number of cast plus directing credits.
   */
  public static of(person: TmdbPersonResponse): PrestigeScore {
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
}

/** Reads OMDb's answer for one film. */
export class OmdbOutcome {
  /**
   * Decides how an OMDb call ended. OMDb answers 200 with `Response: "False"`
   * for unknown films, so that counts as not found rather than an error.
   * @param result - The adapter's result for one imdb id.
   * @returns The outcome to persist, carrying the raw body either way.
   */
  public static from(result: Result<OmdbResponse>): OmdbEnrichResult {
    if (!result.ok) {
      return {
        status: 'error',
        ratings: null,
        raw: result.raw,
        error: result.error,
      };
    }
    if (result.value.response === 'False') {
      return {
        status: 'not_found',
        ratings: null,
        raw: result.raw,
        error: result.value.error,
      };
    }
    return {
      status: 'found',
      ratings: result.value.ratings,
      raw: result.raw,
      error: null,
    };
  }
}
