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
   * Replaces the stored dictionary with TMDB's current one, one genre at a time.
   * @returns How many genres were written.
   * @throws When TMDB cannot be reached or answers with something unusable;
   * there is no row to record a failure on, so the caller must see it.
   */
  public async refresh(): Promise<number> {
    const result = await this.source.getMovieGenres();
    if (!result.ok) {
      throw new Error(`tmdb genres: ${result.error}`);
    }
    await result.value.reduce<Promise<void>>(async (done, genre) => {
      await done;
      await this.repo.upsertGenre(genre);
    }, Promise.resolve());
    return result.value.length;
  }

  /**
   * Fills the dictionary when it is empty and does nothing otherwise, so
   * every run can call it first at the cost of one count query.
   */
  public async ensure(): Promise<void> {
    if ((await this.repo.countGenres()) === 0) {
      await this.refresh();
    }
  }
}
