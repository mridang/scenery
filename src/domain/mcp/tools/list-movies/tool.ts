/**
 * @packageDocumentation
 *
 * `list_movies`. Everything the tool is lives here: what the catalogue says about
 * it, the arguments it accepts, and what it does when called.
 */

import { z } from 'zod';
import { READS, McpTool, toolResults } from '@/lib/mcp';
import { SITE_URL } from '@/domain/site';
import { MovieCards } from '../../movie-cards';
import { MOVIE_LIST_OUTPUT_SCHEMA } from '../schemas';
import { LIST_MOVIES_RESOURCE_URI, viewToolMeta } from '../../ui-resources';
import { MovieFilter } from './filter';
import type {
  JsonSchema,
  ToolAnnotations,
  ToolArgs,
  ToolResult,
} from '@/lib/mcp';
import type { MovieToolContent } from '../../movie-types';
import type { ToolContext } from '../../tool-context';

/** One day in milliseconds. */
const DAY_MS = 24 * 60 * 60 * 1000;

/** The arguments `list_movies` accepts. */
const ListMoviesInput = z
  .object({
    days: z
      .number()
      .int()
      .min(1)
      .max(365)
      .optional()
      .describe(
        'Only movies first posted in the last this many days. 7 gives this week.',
      ),
    query: z
      .string()
      .trim()
      .max(100)
      .optional()
      .describe('Words to find in the title.'),
    genre: z
      .string()
      .trim()
      .max(40)
      .optional()
      .describe('A genre name, such as Drama or Science Fiction.'),
    language: z
      .string()
      .trim()
      .min(2)
      .max(5)
      .optional()
      .describe(
        'The original language as an ISO 639-1 code, such as en or fr.',
      ),
    min_score: z
      .number()
      .min(0)
      .optional()
      .describe(
        'Only movies with at least this score, on the scale the site ranks by.',
      ),
    min_talent: z
      .number()
      .min(0)
      .optional()
      .describe(
        'Only movies whose cast and director have at least this talent score. Use it for big name actors.',
      ),
    sort: z
      .enum(['date', 'score'])
      .default('date')
      .describe('date (newest first) or score (highest first).'),
    limit: z
      .number()
      .int()
      .min(1)
      .max(100)
      .default(20)
      .describe('How many movies to return. 20 by default.'),
  })
  .strict();

/** The `list_movies` tool. */
export class ListMoviesTool extends McpTool<
  'list_movies',
  ToolContext,
  MovieToolContent
> {
  readonly name = 'list_movies';

  readonly title = 'List movies';

  readonly description =
    'Lists movies from the catalogue, with posters, ratings and cast. Use days for a time window, such as 7 for this week, and min_talent for movies with big name actors.';

  readonly input = ListMoviesInput;

  override readonly outputSchema: JsonSchema = MOVIE_LIST_OUTPUT_SCHEMA;

  override readonly meta = viewToolMeta(LIST_MOVIES_RESOURCE_URI);

  readonly annotations: ToolAnnotations = READS;

  override readonly backend = 'the database';

  override async handle(
    args: ToolArgs,
    { catalog }: ToolContext,
  ): Promise<ToolResult<MovieToolContent>> {
    const input = ListMoviesInput.parse(args);
    const view = await catalog.view({
      lang: input.language ?? 'all',
      sort: input.sort,
      view: 'catalog',
    });
    const filter = new MovieFilter(
      {
        sinceMs: input.days === undefined ? undefined : input.days * DAY_MS,
        title: input.query?.toLowerCase(),
        genre: input.genre?.toLowerCase(),
        minScore: input.min_score,
        minTalent: input.min_talent,
      },
      Date.now(),
    );
    const matching = view.movies.filter((movie) => filter.keeps(movie));
    const cards = new MovieCards();
    const movies = matching
      .slice(0, input.limit)
      .map((movie) => cards.card(movie));
    return toolResults.dataResult(
      `${movies.length} of ${matching.length} movies`,
      { movies, matched: matching.length, link: SITE_URL },
    );
  }
}
