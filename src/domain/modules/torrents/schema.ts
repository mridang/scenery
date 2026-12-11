/**
 * @packageDocumentation
 *
 * The tables the torrents module owns: the torrents found for a film and the
 * outcome of the latest search. Both are keyed by the film's IMDb id; the
 * migration declares the key to the movies table, this file does not import
 * the other module.
 */

import {
  index,
  integer,
  sqliteTable,
  text,
  unique,
} from 'drizzle-orm/sqlite-core';

import { LOOKUP_STATUSES, QUALITIES, TORRENT_PROVIDERS } from './model';

/**
 * Torrents found for a film, one row per (film, info hash). `quality` is
 * parsed from the title and null when it could not be told.
 */
export const torrents = sqliteTable(
  'torrents',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    imdb_id: text('imdb_id').notNull(),
    info_hash: text('info_hash').notNull(),
    title: text('title').notNull(),
    raw_title: text('raw_title').notNull(),
    source: text('source'),
    seeders: integer('seeders'),
    size_bytes: integer('size_bytes'),
    quality: text('quality', { enum: QUALITIES }),
    is_hdr: integer('is_hdr').notNull().default(0),
    is_remux: integer('is_remux').notNull().default(0),
    fetched_at: text('fetched_at').notNull(),
  },
  (table) => [
    unique().on(table.imdb_id, table.info_hash),
    index('torrents_imdb_seeders_idx').on(table.imdb_id, table.seeders),
  ],
);

/** The outcome of the latest torrent search for a film, so it is not searched again too soon. */
export const torrentLookups = sqliteTable(
  'torrent_lookups',
  {
    imdb_id: text('imdb_id').primaryKey(),
    status: text('status', { enum: LOOKUP_STATUSES }).notNull(),
    searched_at: text('searched_at').notNull(),
    attempt_count: integer('attempt_count').notNull().default(1),
    result_count: integer('result_count').notNull().default(0),
    last_error: text('last_error'),
    raw_response: text('raw_response'),
    provider: text('provider', { enum: TORRENT_PROVIDERS }),
  },
  (table) => [
    index('torrent_lookups_provider_idx').on(table.provider),
    index('torrent_lookups_searched_idx').on(table.searched_at),
  ],
);
