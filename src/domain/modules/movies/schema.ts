/**
 * @packageDocumentation
 *
 * The tables the movies module owns: one row per film and every release post
 * seen for it. `releases.source_id` points at the sources module's table; the
 * migration declares that key, this file does not import the other module.
 */

import {
  index,
  integer,
  sqliteTable,
  text,
  unique,
} from 'drizzle-orm/sqlite-core';

/**
 * One row per film, keyed by its IMDb id: the only identifier every source
 * shares. Everything else about a film is fetched later and lives in
 * `tmdb_movies`.
 */
export const movies = sqliteTable(
  'movies',
  {
    imdb_id: text('imdb_id').primaryKey(),
    first_seen_at: text('first_seen_at').notNull(),
    last_seen_at: text('last_seen_at').notNull(),

    /**
     * MAX(COALESCE(posted_at, first_seen_at)) over the movie's releases, kept
     * in step by `MovieRepository.upsertRelease`; null while it has none.
     */
    newest_posted_at: text('newest_posted_at'),
  },
  (table) => [index('movies_newest_posted_idx').on(table.newest_posted_at)],
);

/**
 * Every release post seen on a source. The same film can have several
 * (different groups, resolutions, repacks); upserts conflict on the
 * (source, external id) pair.
 */
export const releases = sqliteTable(
  'releases',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    source_id: integer('source_id').notNull(),
    external_id: text('external_id').notNull(),
    imdb_id: text('imdb_id')
      .notNull()
      .references(() => movies.imdb_id),
    title: text('title').notNull(),
    url: text('url').notNull(),
    posted_at: text('posted_at'),
    posted_at_raw: text('posted_at_raw'),
    categories: text('categories'),
    author: text('author'),
    image_url: text('image_url'),
    excerpt: text('excerpt'),
    post_html: text('post_html'),
    first_seen_at: text('first_seen_at').notNull(),
    last_seen_at: text('last_seen_at').notNull(),
  },
  (table) => [
    unique().on(table.source_id, table.external_id),
    index('releases_imdb_idx').on(table.imdb_id),
  ],
);
