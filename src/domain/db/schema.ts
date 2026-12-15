/**
 * @packageDocumentation
 *
 * The typed database schema: every module's tables in one place, so the
 * Drizzle client can be built over all of them. Each module owns its own
 * tables in its `schema.ts`; only the composition root and the documented
 * read models import this combined schema.
 *
 * The hand-written SQL migrations in `/migrations` remain authoritative; the
 * module schemas mirror their result so Drizzle can type the queries. Keep
 * them in sync when adding a migration (they match the live D1 exactly).
 */

export { movies, releases } from '../modules/movies/schema';
export { operations } from '../modules/operations/schema';
export { pushSubscriptions } from '../modules/push/schema';
export {
  answerEvents,
  rankingRuns,
  rankingRunScores,
} from '../modules/rankings/schema';
export {
  fetchAttempts,
  pageSnapshots,
  sources,
} from '../modules/sources/schema';
export { tmdbGenres } from '../modules/genres/schema';
export { tmdbPeople } from '../modules/people/schema';
export { tmdbMovies } from '../modules/tmdb/schema';
export { torrentLookups, torrents } from '../modules/torrents/schema';
