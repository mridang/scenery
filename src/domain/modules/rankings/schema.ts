/**
 * @packageDocumentation
 *
 * The tables the rankings module owns. The migration declares their keys to the
 * movies table; this file does not import the other module.
 */

import {
  blob,
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
} from 'drizzle-orm/sqlite-core';

import type { Answer } from './model';

/** Every answer the owner gave, in order; a null answer takes it back. */
export const answerEvents = sqliteTable(
  'answer_events',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    imdb_id: text('imdb_id').notNull(),
    answer: integer('answer').$type<Answer>(),
    answered_at: text('answered_at').notNull(),
  },
  (table) => [index('answer_events_film_idx').on(table.imdb_id, table.id)],
);

/** One ranking by one scorer, with what it was made from. */
export const rankingRuns = sqliteTable(
  'ranking_runs',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    scorer: text('scorer').notNull(),
    ranked_at: text('ranked_at').notNull(),
    version: text('version'),
    settings: text('settings'),
    answers_through: integer('answers_through'),
    input: blob('input'),
  },
  (table) => [index('ranking_runs_scorer_idx').on(table.scorer, table.id)],
);

/** What each run thought of each film. */
export const rankingRunScores = sqliteTable(
  'ranking_run_scores',
  {
    run_id: integer('run_id').notNull(),
    imdb_id: text('imdb_id').notNull(),
    score: real('score').notNull(),
  },
  (table) => [primaryKey({ columns: [table.run_id, table.imdb_id] })],
);
