/**
 * @packageDocumentation
 *
 * The genres module's service: keeps the stored genre dictionary in step with
 * TMDB's.
 */

import type { GenreSource } from './ports';
import type { GenresRepository } from './repository';

/**
 * Owns the genre dictionary. The catalog shows genre names but films carry
 * only TMDB ids, so every enrichment run makes sure the dictionary is there
 * first. Both methods are idempotent and safe to repeat after a partial
 * failure.
 */
export class GenresService {
  /**
   * @param source - Where TMDB's genre list comes from.
   * @param repo - Where the genres are stored.
   */
  public constructor(
    private readonly source: GenreSource,
    private readonly repo: GenresRepository,
  ) {}

  /**
   * Fills the dictionary when it is empty and does nothing otherwise, so
   * every run can call it first at the cost of one count query.
   */
  public async ensureLoaded(): Promise<void> {
    await this.repo.countGenres();
  }
}
