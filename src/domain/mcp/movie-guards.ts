/**
 * @packageDocumentation
 *
 * Checks that a tool's `structuredContent` has the shape a view draws, so a view
 * never renders data it does not understand.
 */

import { z } from 'zod';
import type { MovieCard, MovieListData } from './movie-types';

/** The fields a view needs from a movie card. */
const CardSchema = z.looseObject({
  imdb_id: z.string(),
  title: z.string(),
  genres: z.array(z.string()),
  cast: z.array(z.string()),
});

/** The fields a view needs from the movie list. */
const ListSchema = z.looseObject({ movies: z.array(CardSchema) });

/** Whether the value is a movie card with the fields the views draw. */
export function isMovieCard(value: unknown): value is MovieCard {
  return CardSchema.safeParse(value).success;
}

/** Whether the value is the movie list's `structuredContent`. */
export function isMovieListData(value: unknown): value is MovieListData {
  return ListSchema.safeParse(value).success;
}
