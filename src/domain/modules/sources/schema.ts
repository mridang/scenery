/**
 * @packageDocumentation
 *
 * The tables the sources module owns: the trackers we ingest from, the raw
 * pages fetched from them and every fetch attempt.
 */

import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { FETCH_STATUSES, SOURCE_SLUGS } from './model';

/** A release tracker we ingest from. Seeded by the first migration. */
export const sources = sqliteTable('sources', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  slug: text('slug', { enum: SOURCE_SLUGS }).notNull().unique(),
  base_url: text('base_url').notNull(),
});

/** The raw HTML of every page fetched successfully, so it can be re-parsed later. */
export const pageSnapshots = sqliteTable(
  'page_snapshots',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    source_id: integer('source_id')
      .notNull()
      .references(() => sources.id),
    page_number: integer('page_number').notNull(),
    page_url: text('page_url').notNull(),
    fetched_at: text('fetched_at').notNull(),
    fetcher: text('fetcher').notNull(),
    http_status: integer('http_status'),
    html: text('html').notNull(),
    byte_size: integer('byte_size').notNull(),
    response_headers: text('response_headers'),
  },
  (table) => [
    index('page_snapshots_src_page_idx').on(
      table.source_id,
      table.page_number,
      table.fetched_at,
    ),
    index('page_snapshots_fetched_idx').on(table.fetched_at),
  ],
);

/**
 * Every fetch attempt, successful or not. A failed attempt keeps the
 * response body when there was one, for post-mortems.
 */
export const fetchAttempts = sqliteTable(
  'fetch_attempts',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    source_id: integer('source_id')
      .notNull()
      .references(() => sources.id),
    page_number: integer('page_number').notNull(),
    page_url: text('page_url').notNull(),
    attempt_number: integer('attempt_number').notNull(),
    started_at: text('started_at').notNull(),
    finished_at: text('finished_at'),
    status: text('status', { enum: FETCH_STATUSES }).notNull(),
    http_status: integer('http_status'),
    error: text('error'),
    response_body: text('response_body'),
    snapshot_id: integer('snapshot_id').references(() => pageSnapshots.id),
  },
  (table) => [
    index('fetch_attempts_src_page_idx').on(
      table.source_id,
      table.page_number,
      table.attempt_number,
    ),
    index('fetch_attempts_status_idx').on(table.status, table.started_at),
  ],
);
