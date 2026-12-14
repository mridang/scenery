/**
 * @packageDocumentation
 *
 * What the server says about itself, and the instructions an assistant reads
 * when it connects.
 */

import type { ServerInfo } from '@/lib/mcp';

/** The name and version the server reports. */
export const SERVER_INFO: ServerInfo = { name: 'scenery', version: '0.1.0' };

/** The instructions an assistant reads when it connects. */
export const INSTRUCTIONS =
  'Scenery tracks new movie releases and ranks them. Use list_movies to find movies, with filters for the time window, genre, language, score and talent. Use get_movie to show one movie by its IMDb id. Both show posters in a view. The catalogue is public, so no sign-in is needed.';
