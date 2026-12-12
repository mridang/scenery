/**
 * @packageDocumentation
 *
 * The HTTP adapter for the OMDb API: one call per IMDb id. Deciding whether
 * the answer means found, not found or error belongs to the omdb module.
 */

import { JsonClient } from '@/domain/http/client';
import { OmdbResponseSchema } from '@/domain/modules/omdb';
import type { Result } from '@/domain/http/client';
import type { OmdbApi, OmdbResponse } from '@/domain/modules/omdb';

/** How to reach OMDb: the key and, for tests, a different API root. */
export interface OmdbClientOptions {
  readonly apiKey: string;
  /** Replaces the API root, which is `https://www.omdbapi.com/` by default. */
  readonly baseUrl?: string;
}

/** Calls OMDb and returns the coerced ratings; failures come back as a `Result`. */
export class OmdbClient implements OmdbApi {
  private readonly http: JsonClient;
  private readonly apiKey: string;

  /**
   * @param options - The key and optional API root.
   * @param fetcher - The transport; swap it for a retrying or stubbed one.
   * @throws When no API key is given, because every request would be rejected.
   */
  public constructor(
    options: OmdbClientOptions,
    fetcher: typeof fetch = globalThis.fetch,
  ) {
    if (!options.apiKey) {
      throw new Error('OmdbClient requires an apiKey');
    }
    this.apiKey = options.apiKey;
    this.http = new JsonClient(
      options.baseUrl ?? 'https://www.omdbapi.com/',
      fetcher,
    );
  }

  /**
   * Fetches the ratings for one film.
   * @param imdbId - An id such as `tt0133093`.
   * @returns The coerced response; unknown films arrive as `response: "False"`, not as an error.
   */
  public readonly fetchByImdb = async (
    imdbId: string,
  ): Promise<Result<OmdbResponse>> =>
    this.http.request(
      { path: '', query: { i: imdbId, apikey: this.apiKey } },
      OmdbResponseSchema,
    );
}
