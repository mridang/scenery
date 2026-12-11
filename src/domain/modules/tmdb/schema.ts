/**
 * @packageDocumentation
 *
 * The tables the tmdb module owns: TMDB's genre list, what TMDB and OMDb know
 * about each film, and the people credited on them. `tmdb_movies.imdb_id` is
 * the film's IMDb id; the migration declares the key to the movies table, this
 * file does not import the other module.
 */

import { sql } from 'drizzle-orm';
import {
  index,
  integer,
  real,
  sqliteTable,
  text,
} from 'drizzle-orm/sqlite-core';

import { TMDB_STATUSES } from './model';

/** TMDB's genre list: id to name. */
export const tmdbGenres = sqliteTable('tmdb_genres', {
  id: integer('id').primaryKey(),
  name: text('name').notNull(),
});

/**
 * What TMDB (and then OMDB) knows about a film, one row per film keyed by its
 * IMDb id. `status` records how the TMDB lookup went; the OMDB ratings sit on
 * the same row so the catalog view needs no extra join.
 */
export const tmdbMovies = sqliteTable(
  'tmdb_movies',
  {
    imdb_id: text('imdb_id').primaryKey(),
    tmdb_id: integer('tmdb_id'),
    status: text('status', { enum: TMDB_STATUSES }).notNull(),
    title: text('title'),
    original_title: text('original_title'),
    release_date: text('release_date'),
    release_year: integer('release_year'),
    overview: text('overview'),
    poster_path: text('poster_path'),
    backdrop_path: text('backdrop_path'),
    genre_ids: text('genre_ids'),
    popularity: real('popularity'),
    vote_average: real('vote_average'),
    vote_count: integer('vote_count'),
    raw_response: text('raw_response').notNull(),
    fetched_at: text('fetched_at').notNull(),
    error: text('error'),
    runtime: integer('runtime'),
    director: text('director'),
    top_cast: text('top_cast'),
    credits_fetched_at: text('credits_fetched_at'),
    raw_credits: text('raw_credits'),
    talent_score: real('talent_score'),
    cast_ids: text('cast_ids'),
    director_ids: text('director_ids'),
    budget: integer('budget'),
    revenue: integer('revenue'),
    production_companies: text('production_companies'),
    original_language: text('original_language'),
    omdb_status: text('omdb_status'),
    omdb_fetched_at: text('omdb_fetched_at'),
    omdb_raw: text('omdb_raw'),
    imdb_rating: real('imdb_rating'),
    imdb_votes: integer('imdb_votes'),
    metacritic_score: integer('metacritic_score'),
    rt_score: integer('rt_score'),
  },
  (table) => [
    index('tmdb_movies_tmdb_idx').on(table.tmdb_id),
    index('tmdb_movies_status_idx').on(table.status),
    // Films whose credits are still to be fetched.
    index('tmdb_movies_credits_pending_idx')
      .on(table.status)
      .where(sql`${table.credits_fetched_at} IS NULL`),
    index('tmdb_movies_talent_idx').on(table.talent_score),
    index('tmdb_movies_lang_idx').on(table.original_language),
    index('tmdb_movies_fetched_idx').on(table.fetched_at),
    // Found movies still missing OMDB ratings (or whose OMDB lookup failed).
    index('tmdb_movies_omdb_pending_idx')
      .on(table.status)
      .where(
        sql`${table.omdb_status} IS NULL OR ${table.omdb_status} = 'error'`,
      ),
  ],
);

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
