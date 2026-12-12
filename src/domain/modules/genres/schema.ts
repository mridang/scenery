/**
 * @packageDocumentation
 *
 * The table the genres module owns: TMDB's genre dictionary, which the catalog
 * reads to turn the genre ids stored on a film into names.
 */

import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

/** TMDB's genre list: id to name. */
export const tmdbGenres = sqliteTable('tmdb_genres', {
  id: integer('id').primaryKey(),
  name: text('name').notNull(),
});
