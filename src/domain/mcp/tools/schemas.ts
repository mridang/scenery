/**
 * @packageDocumentation
 *
 * The output schemas of the movie tools, written in JSON Schema so the server
 * advertises them as `outputSchema` exactly as they are.
 */

import type { JsonSchema } from '@/lib/mcp';

/** The schema of one movie card. */
const MOVIE_CARD_SCHEMA = {
  type: 'object',
  properties: {
    imdb_id: { type: 'string' },
    title: { type: 'string' },
    year: { type: ['integer', 'null'] },
    poster_url: { type: ['string', 'null'] },
    genres: { type: 'array', items: { type: 'string' } },
    cast: { type: 'array', items: { type: 'string' } },
    director: { type: ['string', 'null'] },
    score: { type: 'number' },
    tier: { type: 'string' },
    talent_score: { type: ['number', 'null'] },
    release_date: { type: ['string', 'null'] },
    first_posted_at: { type: ['string', 'null'] },
    runtime: { type: ['integer', 'null'] },
    language: { type: ['string', 'null'] },
    tmdb_rating: { type: ['number', 'null'] },
    imdb_rating: { type: ['number', 'null'] },
    metacritic_score: { type: ['number', 'null'] },
    rt_score: { type: ['number', 'null'] },
    link: { type: 'string' },
  },
  required: ['imdb_id', 'title', 'genres', 'cast', 'score', 'tier', 'link'],
} as const;

/** The output of `list_movies`. */
export const MOVIE_LIST_OUTPUT_SCHEMA: JsonSchema = {
  type: 'object',
  properties: {
    movies: { type: 'array', items: MOVIE_CARD_SCHEMA },
    matched: { type: 'integer' },
    link: { type: 'string' },
  },
  required: ['movies', 'matched', 'link'],
};

/** The output of `get_movie`. */
export const MOVIE_CARD_OUTPUT_SCHEMA: JsonSchema = MOVIE_CARD_SCHEMA;
