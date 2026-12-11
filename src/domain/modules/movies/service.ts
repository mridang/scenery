/**
 * @packageDocumentation
 *
 * The rules of the movies module. Recording a release also creates the film it
 * is about and keeps the film's newest post time in step, in one batch.
 */

import type { ReleaseInput } from './model';
import type { MovieRepository } from './repository';

/** What the rest of the app can ask of the movies module. @public */
export class MoviesService {
  public constructor(private readonly repository: MovieRepository) {}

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
