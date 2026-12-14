/**
 * @packageDocumentation
 *
 * `get_movie`. Everything the tool is lives here: what the catalogue says about
 * it, the arguments it accepts, and what it does when called.
 */

import { z } from 'zod';
import { READS, McpTool, toolResults } from '@/lib/mcp';
import { MovieCards } from '../../movie-cards';
import { MOVIE_CARD_OUTPUT_SCHEMA } from '../schemas';
import { GET_MOVIE_RESOURCE_URI, viewToolMeta } from '../../ui-resources';
import type {
  JsonSchema,
  ToolAnnotations,
  ToolArgs,
  ToolResult,
} from '@/lib/mcp';
import type { MovieToolContent } from '../../movie-types';
import type { ToolContext } from '../../tool-context';

/** The arguments `get_movie` accepts. */
const GetMovieInput = z
  .object({
    imdb_id: z
      .string()
      .regex(/^tt\d{1,10}$/u)
      .describe('The IMDb id, such as tt0111161.'),
  })
  .strict();

/** The `get_movie` tool. */
export class GetMovieTool extends McpTool<
  'get_movie',
  ToolContext,
  MovieToolContent
> {
  readonly name = 'get_movie';

  readonly title = 'Show a movie';

  readonly description =
    'Shows one movie by its IMDb id: its poster, ratings, cast and director, and its score.';

  readonly input = GetMovieInput;

  override readonly outputSchema: JsonSchema = MOVIE_CARD_OUTPUT_SCHEMA;

  override readonly meta = viewToolMeta(GET_MOVIE_RESOURCE_URI);

  readonly annotations: ToolAnnotations = READS;

  override readonly backend = 'the database';

  override async handle(
    args: ToolArgs,
    { catalog }: ToolContext,
  ): Promise<ToolResult<MovieToolContent>> {
    const { imdb_id: imdbId } = GetMovieInput.parse(args);
    const view = await catalog.view({
      lang: 'all',
      sort: 'score',
      view: 'catalog',
    });
    const found = view.movies.find((movie) => movie.row.imdb_id === imdbId);
    if (!found) {
      return toolResults.errorResult(
        `No movie has the IMDb id ${imdbId}. Use list_movies to find one.`,
      );
    }
    const card = new MovieCards().card(found);
    return toolResults.dataResult(card.title, card);
  }
}
