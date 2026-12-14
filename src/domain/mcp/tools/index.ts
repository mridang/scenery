/**
 * @packageDocumentation
 *
 * Every tool this app offers. Adding one means writing its class beside this
 * file and naming it here; nothing else holds a list to keep in step.
 */

import { ToolRegistry } from '@/lib/mcp';
import { GetMovieTool } from './get-movie/tool';
import { ListMoviesTool } from './list-movies/tool';
import type { NameOf } from '@/lib/mcp';
import type { MovieToolContent } from '../movie-types';
import type { ToolContext } from '../tool-context';

export { GetMovieTool } from './get-movie/tool';
export { ListMoviesTool } from './list-movies/tool';

/**
 * Every tool, in the order the catalogue lists them.
 */
export const TOOLS = [new ListMoviesTool(), new GetMovieTool()] as const;

/** The name of one of this app's tools. */
export type ToolName = NameOf<typeof TOOLS>;

/** Every tool this app offers, looked up by name. */
export const TOOL_REGISTRY = new ToolRegistry<
  ToolName,
  ToolContext,
  MovieToolContent
>(TOOLS);
