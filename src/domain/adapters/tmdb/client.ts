/**
 * @packageDocumentation
 *
 * The HTTP adapter for TMDB's REST API. It only maps each endpoint to a path,
 * a query and a response schema; what to do with the answers belongs to the
 * tmdb module.
 */

import { JsonClient } from '@/domain/http/client';
import { TmdbGenresResponseSchema } from '@/domain/modules/genres';
import { TmdbPersonResponseSchema } from '@/domain/modules/people';
import {
  TmdbFindResponseSchema,
  TmdbMovieResponseSchema,
} from '@/domain/modules/tmdb';
import type { Result } from '@/domain/http/client';
import type { GenreSource, TmdbGenre } from '@/domain/modules/genres';
import type { PersonSource, TmdbPersonResponse } from '@/domain/modules/people';
import type {
  TmdbApi,
  TmdbFindResponse,
  TmdbMovieResponse,
} from '@/domain/modules/tmdb';

/** How to reach TMDB: the key and, for tests, a different API root. */
export interface TmdbClientOptions {
  /** TMDB v3 API key. Required. */
  readonly apiKey: string;
  /** Replaces the API root, which is `https://api.themoviedb.org/3` by default. */
  readonly baseUrl?: string;
}

const ACCEPT_JSON: RequestInit = { headers: { Accept: 'application/json' } };

/**
 * Calls TMDB and returns typed results. Every failure, network or schema, comes
 * back as a `Result` so a caller can record it instead of catching.
 */
export class TmdbClient implements TmdbApi, GenreSource, PersonSource {
  private readonly http: JsonClient;
  private readonly apiKey: string;

  /**
   * @param options - The key and optional API root.
   * @param fetcher - The transport; swap it for a retrying or stubbed one.
   * @throws When no API key is given, because every request would be rejected.
   */
  public constructor(
    options: TmdbClientOptions,
    fetcher: typeof fetch = globalThis.fetch,
  ) {
    if (!options.apiKey) {
      throw new Error('TmdbClient requires apiKey');
    }
    this.apiKey = options.apiKey;
    this.http = new JsonClient(
      options.baseUrl ?? 'https://api.themoviedb.org/3',
      fetcher,
    );
  }

  /**
   * Fetches the whole movie-genre dictionary.
   * @returns The genres, or an empty list when TMDB sends none.
   */
  public readonly getMovieGenres = async (): Promise<Result<TmdbGenre[]>> => {
    const result = await this.http.request(
      {
        path: '/genre/movie/list',
        query: { api_key: this.apiKey },
        init: ACCEPT_JSON,
      },
      TmdbGenresResponseSchema,
    );
    return result.ok ? { ...result, value: result.value.genres ?? [] } : result;
  };

  /**
   * Looks a film up by IMDb id.
   * @param imdbId - An id such as `tt0133093`.
   * @returns The `/find` body; its `movie_results` is empty when TMDB has no match.
   */
  public readonly findByImdb = async (
    imdbId: string,
  ): Promise<Result<TmdbFindResponse>> =>
    this.http.request(
      {
        path: `/find/${encodeURIComponent(imdbId)}`,
        query: { external_source: 'imdb_id', api_key: this.apiKey },
        init: ACCEPT_JSON,
      },
      TmdbFindResponseSchema,
    );

  /**
   * Fetches one film with its credits in a single round trip.
   * @param tmdbId - TMDB's own film id, not the IMDb id.
   */
  public readonly getMovieWithCredits = async (
    tmdbId: number,
  ): Promise<Result<TmdbMovieResponse>> =>
    this.http.request(
      {
        path: `/movie/${tmdbId}`,
        query: { append_to_response: 'credits', api_key: this.apiKey },
        init: ACCEPT_JSON,
      },
      TmdbMovieResponseSchema,
    );

  /**
   * Fetches one person with their whole filmography.
   * @param personId - TMDB's person id.
   */
  public readonly getPersonWithCredits = async (
    personId: number,
  ): Promise<Result<TmdbPersonResponse>> =>
    this.http.request(
      {
        path: `/person/${personId}`,
        query: { append_to_response: 'movie_credits', api_key: this.apiKey },
        init: ACCEPT_JSON,
      },
      TmdbPersonResponseSchema,
    );
}
