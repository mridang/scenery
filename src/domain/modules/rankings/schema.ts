/**
 * @packageDocumentation
 *
 * The tables the rankings module owns. The migration declares their keys to the
 * movies table; this file does not import the other module.
 */

import {
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
} from 'drizzle-orm/sqlite-core';

import type { Answer } from './model';

/** The owner's answer on a film: 0 skip, 1 maybe, 2 want. */
export const filmAnswers = sqliteTable('film_answers', {
  imdb_id: text('imdb_id').primaryKey(),
  answer: integer('answer').$type<Answer>().notNull(),
  answered_at: text('answered_at').notNull(),
});

/** What each scorer last thought of each film. */
export const rankingScores = sqliteTable(
  'ranking_scores',
  {
    scorer: text('scorer').notNull(),
    imdb_id: text('imdb_id').notNull(),
    score: real('score').notNull(),
    ranked_at: text('ranked_at').notNull(),
  },
  (table) => [primaryKey({ columns: [table.scorer, table.imdb_id] })],
);
