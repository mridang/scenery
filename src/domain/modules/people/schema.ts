/**
 * @packageDocumentation
 *
 * The table the people module owns: directors and cast members looked up on
 * TMDB, each with a prestige score used to rank films by their talent.
 */

import {
  index,
  integer,
  real,
  sqliteTable,
  text,
} from 'drizzle-orm/sqlite-core';

/** A person (director or cast member) looked up on TMDB, with a prestige score. */
export const tmdbPeople = sqliteTable(
  'tmdb_people',
  {
    id: integer('id').primaryKey(),
    name: text('name'),
    popularity: real('popularity'),
    known_for_department: text('known_for_department'),
    fetched_at: text('fetched_at').notNull(),
    raw_response: text('raw_response'),
    prestige_score: real('prestige_score'),
    total_credits: integer('total_credits'),
    raw_credits: text('raw_credits'),
  },
  (table) => [index('tmdb_people_prestige_idx').on(table.prestige_score)],
);
