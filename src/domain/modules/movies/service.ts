/**
 * @packageDocumentation
 *
 * The rules of the movies module. Recording a release also creates the film it
 * is about and keeps the film's newest post time in step, in one batch.
 */

import type { ReleaseInput } from './model';
import type { MoviesStore } from './ports';

/**
 * The movies module's entry point for the rest of the app. It exists so
 * callers record releases without knowing how films are stored.
 * @public
 */
export class MoviesService {
  /**
   * @param repository - Where films and releases are kept.
   */
  public constructor(private readonly repository: MoviesStore) {}

  /** Whether the catalog has this film. */
  public async has(imdbId: string): Promise<boolean> {
    return this.repository.has(imdbId);
  }

  /**
   * Record one release post, creating or touching its film.
   * @param sourceId - PK of the source the release was seen on
   * @param release - the release as the source showed it
   * @param now - the time to stamp it with (RFC 3339)
   */
  public async recordRelease(
    sourceId: number,
    release: ReleaseInput,
    now: string,
  ): Promise<void> {
    await this.repository.upsertRelease(sourceId, release, now);
  }
}
