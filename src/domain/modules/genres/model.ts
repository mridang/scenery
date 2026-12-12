/**
 * @packageDocumentation
 *
 * What the genres module knows: the shape of TMDB's genre dictionary. The HTTP
 * adapter imports these schemas so it validates exactly what the module
 * stores.
 */

import { z } from 'zod';

import type { ApiModel } from '@/domain/http/client';

/** One genre row as TMDB's `/genre/movie/list` returns it. */
export const TmdbGenreSchema = z.object({ id: z.number(), name: z.string() });

/** A parsed {@link TmdbGenreSchema}: the id TMDB uses on films and its display name. */
export type TmdbGenre = z.infer<typeof TmdbGenreSchema> & ApiModel;

/** The body of `/genre/movie/list`; `genres` is optional because TMDB can answer without it. */
export const TmdbGenresResponseSchema = z.object({
  genres: z.array(TmdbGenreSchema).optional(),
});

/** A parsed {@link TmdbGenresResponseSchema}. */
export type TmdbGenresResponse = z.infer<typeof TmdbGenresResponseSchema> &
  ApiModel;
