/**
 * @packageDocumentation
 *
 * What the tmdb module knows: how a TMDB lookup ended, the shapes of TMDB's
 * `/find` and `/movie` responses the repository and service parse, and the
 * small classes that turn those shapes into stored columns. The HTTP adapter
 * imports these schemas so it validates exactly what the module expects.
 */

import { z } from 'zod';

import type { ApiModel } from '@/domain/http/client';

/** The three ways a TMDB enrichment can end. "pending" means no row exists, so it is not a value. */
export const TMDB_STATUSES = ['found', 'not_found', 'error'] as const;

/** One of {@link TMDB_STATUSES}. */
export type TmdbStatus = (typeof TMDB_STATUSES)[number];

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
  release_date: z.string().optional(),
  popularity: z.number().optional(),
  vote_average: z.number().optional(),
  vote_count: z.number().optional(),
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

/** The JSON array of TMDB ids stored in `cast_ids` and `director_ids`. */
const ID_LIST = z.array(z.number());

/** Reads the person ids a film stores as JSON text. */
export class PersonIds {
  /**
   * Parses the id lists of one film, skipping a column that is empty or holds
   * something other than an array of numbers.
   * @param columns - The raw `cast_ids` and `director_ids` values.
   * @returns Every id found, in column order, duplicates included.
   */
  public static parse(
    ...columns: readonly (string | null)[]
  ): readonly number[] {
    return columns
      .filter((raw): raw is string => raw !== null)
      .flatMap((raw) => {
        try {
          return ID_LIST.parse(JSON.parse(raw));
        } catch {
          return [];
        }
      });
  }
}

/** The film columns derived from a `/movie` response's credits and companies. */
export interface CreditColumns {
  readonly director: string | null;
  readonly top_cast: string | null;
  readonly cast_ids: string | null;
  readonly director_ids: string | null;
  readonly production_companies: string | null;
}

/**
 * Maps a `/movie` response to the credit columns of `tmdb_movies`. Storing a
 * film's credits and backfilling columns added later both need exactly this
 * mapping, so it lives here once.
 */
export class MovieCredits {
  /**
   * Reads a `/movie` body that was stored as text.
   * @param stored - The text kept in `raw_credits`.
   * @returns The parsed response, or null when the text is not a valid one.
   */
  public static parseStored(stored: string): TmdbMovieResponse | null {
    try {
      return TmdbMovieResponseSchema.parse(JSON.parse(stored));
    } catch {
      return null;
    }
  }

  /**
   * Derives the director names, the five top-billed cast, the person ids and
   * the production companies, each as JSON text or null when there is none.
   * @param movie - The parsed `/movie` response.
   */
  public static columns(movie: TmdbMovieResponse): CreditColumns {
    const crew = (movie.credits?.crew ?? []).filter(
      (member) => member.job === 'Director',
    );
    const cast = (movie.credits?.cast ?? []).slice(0, 5);
    const directors = crew.flatMap((member) =>
      member.name ? [member.name] : [],
    );
    const directorIds = crew.flatMap((member) =>
      typeof member.id === 'number' ? [member.id] : [],
    );
    const castIds = cast.flatMap((member) =>
      typeof member.id === 'number' ? [member.id] : [],
    );
    const companies = (movie.production_companies ?? [])
      .filter((company) => company.id !== undefined)
      .map((company) => ({ id: company.id, name: company.name }));
    return {
      director: directors.length > 0 ? directors.join(', ') : null,
      top_cast:
        cast.length > 0
          ? JSON.stringify(
              cast.map((member) => ({
                name: member.name,
                character: member.character,
              })),
            )
          : null,
      cast_ids: castIds.length > 0 ? JSON.stringify(castIds) : null,
      director_ids: directorIds.length > 0 ? JSON.stringify(directorIds) : null,
      production_companies:
        companies.length > 0 ? JSON.stringify(companies) : null,
    };
  }
}

/** The OMDb columns of one film, as the ratings store writes them. */
export interface RatingsRecord {
  readonly status: TmdbStatus;
  readonly ratings: {
    readonly imdb_rating: number | null;
    readonly imdb_votes: number | null;
    readonly metacritic_score: number | null;
    readonly rt_score: number | null;
  } | null;
  readonly raw: string;
}

/** A film whose scores and vote counts are due to be fetched again. */
export interface DueFilm {
  readonly imdbId: string;
  readonly tmdbId: number;
  readonly releaseDate: string | null;
}

/**
 * When a film is asked for its figures again. They move most in the first
 * weeks, so a film is refreshed until 30 days after its release and then left.
 */
export class RefreshSchedule {
  /**
   * @param now - The time of this attempt.
   * @param releaseDate - The film's release date; a film without a readable one
   * stays due, because a later answer can supply it.
   * @param succeeded - Whether every source answered.
   * @returns The ISO time of the next refresh, or null when the film is finished.
   */
  public static next(
    now: Date,
    releaseDate: string | null,
    succeeded: boolean,
  ): string | null {
    const day = 86_400_000;
    const after = (days: number): string =>
      new Date(now.getTime() + days * day).toISOString();
    if (!succeeded) {
      return after(1);
    }
    const released = Date.parse(releaseDate ?? '');
    return now.getTime() >= released + 30 * day ? null : after(3);
  }
}

/** The part of a Rotten Tomatoes search answer that is read. */
export const CriticSearchSchema = z.object({
  hits: z.array(
    z.object({
      title: z.string(),
      releaseYear: z.number().nullish(),
      type: z.string().nullish(),
      rottenTomatoes: z
        .object({ criticsScore: z.number().nullish() })
        .nullish(),
    }),
  ),
});
/** A parsed {@link CriticSearchSchema}. */
export type CriticSearch = z.infer<typeof CriticSearchSchema> & ApiModel;

/** Picks a film's critics score out of a title search. */
export class CriticMatch {
  /**
   * The search is by text, so a hit only counts when it is a movie with the
   * same title, and only when one such hit has a score: a wrong score is worse
   * than none. The release year must be the same. When no hit at all has that
   * year, one year either side is accepted, because a festival premiere and the
   * release often fall in neighbouring years.
   * @returns The score, or null when no single scored hit matches.
   */
  public static score(
    search: CriticSearch,
    title: string,
    releaseYear: number,
  ): number | null {
    const plain = (text: string): string =>
      text
        .normalize('NFKD')
        .toLowerCase()
        .replaceAll(/[^\p{L}\p{N}]/gu, '');
    const same = search.hits.filter(
      (hit) => hit.type === 'movie' && plain(hit.title) === plain(title),
    );
    const sameYear = same.filter((hit) => hit.releaseYear === releaseYear);
    const near =
      sameYear.length > 0
        ? sameYear
        : same.filter(
            (hit) => Math.abs((hit.releaseYear ?? 0) - releaseYear) === 1,
          );
    const scores = near.flatMap((hit) => {
      const score = hit.rottenTomatoes?.criticsScore;
      return score === null || score === undefined ? [] : [score];
    });
    return scores.length === 1 ? (scores[0] ?? null) : null;
  }
}
