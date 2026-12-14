/**
 * @packageDocumentation
 *
 * Fetching a film's figures again: TMDB's vote counts and budget, and OMDb's
 * scores, then setting when the film is next due.
 */

import type { OmdbService } from '@/domain/modules/omdb';
import type { DueFilm, TmdbService } from '@/domain/modules/tmdb';

/** Refreshes one film through the tmdb and omdb modules. */
export class RefreshFilm {
  /**
   * @param tmdb - Fetches the figures and keeps the schedule.
   * @param omdb - Fetches the scores.
   */
  public constructor(
    private readonly tmdb: TmdbService,
    private readonly omdb: OmdbService,
  ) {}

  /**
   * @param film - The film that is due.
   * @returns Whether both sources answered; if not, it is retried next day.
   */
  public async run(film: DueFilm): Promise<boolean> {
    const figures = await this.tmdb.refreshFigures(film);
    const scores = await this.omdb.refreshOne(film.imdbId);
    // After OMDb, so the search runs only for a score OMDb did not give.
    await this.tmdb.fillCriticScore(film.imdbId);
    await this.tmdb.scheduleRefresh(film, figures && scores);
    return figures && scores;
  }
}
