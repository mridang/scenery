/**
 * @packageDocumentation
 *
 * What the movies service needs from the outside world, stated as an interface
 * so the service never depends on a concrete database class.
 */

import type { ReleaseInput } from './model';

/**
 * The storage the movies service writes through. Implemented by
 * `MovieRepository`; tests and other storage back ends can implement it too.
 * @public
 */
export interface MoviesStore {
  /** Whether a film with this IMDb id exists. */
  has(imdbId: string): Promise<boolean>;
  /**
   * Stores one release together with its parent film and refreshes the film's
   * newest post time, as one atomic batch.
   * @param sourceId - PK of the source the release was seen on
   * @param release - the release as the source showed it
   * @param now - the time to stamp the rows with (RFC 3339)
   */
  upsertRelease(
    sourceId: number,
    release: ReleaseInput,
    now: string,
  ): Promise<void>;
}
