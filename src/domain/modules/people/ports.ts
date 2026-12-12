/**
 * @packageDocumentation
 *
 * What the people module needs from outside: TMDB's person endpoint and the
 * list of people the films reference. The composition root satisfies the first
 * with the TMDB adapter and the second with the tmdb module's service.
 */

import type { Result } from '@/domain/http/client';
import type { TmdbPersonResponse } from './model';

/** The one TMDB call {@link PeopleService} makes. Failure is a `Result`, never a throw. */
export interface PersonSource {
  /** Fetches one person with their filmography appended. */
  getPersonWithCredits: (
    personId: number,
  ) => Promise<Result<TmdbPersonResponse>>;
}

/**
 * Which people the stored films credit. The films live in another module, so
 * this module asks for the ids instead of reading that module's table.
 */
export interface MovieReferences {
  /** Every person id credited on any found film. */
  all: () => Promise<Set<number>>;
  /** The person ids credited on one film, without duplicates. */
  forMovie: (imdbId: string) => Promise<number[]>;
}
