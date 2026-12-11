/**
 * @packageDocumentation
 *
 * What the tmdb module knows: how a TMDB lookup ended. The OMDb ratings that
 * sit on the same row have their own shape in `omdb/model.ts`.
 */

/** TMDB enrichment outcome for a movie. ("pending" = no row, not a value.) */
export const TMDB_STATUSES = ['found', 'not_found', 'error'] as const;
export type TmdbStatus = (typeof TMDB_STATUSES)[number];
