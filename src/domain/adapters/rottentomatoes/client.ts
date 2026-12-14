/**
 * @packageDocumentation
 *
 * The HTTP adapter for the search index behind rottentomatoes.com. Rotten
 * Tomatoes has no public API, so this can stop working without notice. It only
 * asks and decodes; which hit is the film belongs to the tmdb module.
 */

import { JsonClient } from '@/domain/http/client';
import { CriticSearchSchema } from '@/domain/modules/tmdb';
import type { Result } from '@/domain/http/client';
import type { CriticSearch, CriticSearchApi } from '@/domain/modules/tmdb';

/** The search index's public identifiers, as the website itself sends them. */
export interface RottenTomatoesClientOptions {
  readonly appId: string;
  readonly searchKey: string;
}

/** Searches Rotten Tomatoes by title; failures come back as a `Result`. */
export class RottenTomatoesClient implements CriticSearchApi {
  private readonly http: JsonClient;

  /**
   * @param options - The index identifiers.
   * @param fetcher - The transport; swap it for a retrying or stubbed one.
   */
  public constructor(
    private readonly options: RottenTomatoesClientOptions,
    fetcher: typeof fetch = globalThis.fetch,
  ) {
    this.http = new JsonClient(
      `https://${options.appId}-dsn.algolia.net/1/indexes/content_rt`,
      fetcher,
    );
  }

  /**
   * @param title - The film's title.
   * @returns The first ten matches.
   */
  public readonly search = async (
    title: string,
  ): Promise<Result<CriticSearch>> =>
    this.http.request(
      {
        path: '',
        query: {
          'x-algolia-application-id': this.options.appId,
          'x-algolia-api-key': this.options.searchKey,
          query: title,
          hitsPerPage: '10',
          attributesToRetrieve: 'title,releaseYear,type,rottenTomatoes',
          attributesToHighlight: '',
        },
      },
      CriticSearchSchema,
    );
}
