/**
 * @packageDocumentation
 *
 * The app's Drizzle client: the platform's D1 factory from `@/lib/cloudflare`
 * bound to this app's own schema. This is where the schema and the D1 binding
 * meet, so the libraries stay schema-agnostic.
 */

import { databases, runtime } from '@/lib/cloudflare';
import {
  fetchAttempts,
  answerEvents,
  movies,
  operations,
  pageSnapshots,
  pushSubscriptions,
  rankingRuns,
  rankingRunScores,
  releases,
  sources,
  tmdbGenres,
  tmdbMovies,
  tmdbPeople,
  torrentLookups,
  torrents,
} from './schema';
import type { Database as GenericDatabase } from '@/lib/cloudflare';

const schema = {
  fetchAttempts,
  answerEvents,
  movies,
  operations,
  pageSnapshots,
  pushSubscriptions,
  rankingRuns,
  rankingRunScores,
  releases,
  sources,
  tmdbGenres,
  tmdbMovies,
  tmdbPeople,
  torrentLookups,
  torrents,
};

/** A Drizzle client typed against this app's schema. @public */
export type Database = GenericDatabase<typeof schema>;

/** Wrap a D1 binding (a Workflow's `env.DB`, a test's fake) in the app client. */
export function databaseFrom(binding: D1Database): Database {
  return databases.create(binding, schema);
}

/** The app client for the current request's D1 binding. */
export function database(): Database {
  return databaseFrom(runtime.db());
}
