/**
 * @packageDocumentation
 *
 * The tmdb module's service: turns TMDB lookups into stored film rows and
 * scores films by their people.
 */

import { CriticMatch, MovieCredits, PersonIds, RefreshSchedule } from './model';
import type { DueFilm, TmdbStatus } from './model';
import type { CriticSearchApi, PrestigeSource, TmdbApi } from './ports';
import type { TmdbRepository } from './repository';

/**
 * TMDB enrichment of films, exposed as granular units of work, one per public
 * method, so a caller can run as much as fits its own subrequest budget and
 * checkpoint between units.
 *
 * Every method is idempotent: re-running after a partial failure picks up
 * whatever is still pending. Fetch failures are recorded against the row, not
 * thrown.
 */
export class TmdbService {
  /**
   * @param client - Where TMDB's film data comes from.
   * @param repo - Where film rows are stored.
   * @param prestige - How much each person is worth when scoring films.
   * @param critics - Where a missing critics score is looked for.
   */
  public constructor(
    private readonly client: TmdbApi,
    private readonly repo: TmdbRepository,
    private readonly prestige: PrestigeSource,
    private readonly critics: CriticSearchApi,
  ) {}

  /**
   * Enriches one film: a `/find` by IMDb id, then the film's credits. That is
   * at most two TMDB subrequests, well under any per-invocation cap.
   * @param imdbId - The film's IMDb id.
   * @returns How it ended; the row is written either way, so a caller only
   * needs the verdict for its step result.
   */
  public async enrichMovie(imdbId: string): Promise<TmdbStatus> {
    const now = new Date().toISOString();
    const find = await this.client.findByImdb(imdbId);
    if (!find.ok) {
      await this.repo.recordMovieError(imdbId, find.raw, find.error, now);
      return 'error';
    }
    const movie = find.value.movie_results?.[0];
    if (!movie) {
      await this.repo.recordMovieNotFound(imdbId, find.raw, now);
      return 'not_found';
    }
    await this.repo.upsertFoundMovie(imdbId, movie, find.raw, now);

    const credits = await this.client.getMovieWithCredits(movie.id);
    await (credits.ok
      ? this.repo.updateMovieCredits(
          imdbId,
          credits.value,
          credits.raw,
          new Date().toISOString(),
        )
      : this.repo.recordCreditsError(
          imdbId,
          credits.raw,
          credits.error,
          new Date().toISOString(),
        ));
    return 'found';
  }

  /**
   * The films due a refresh, the longest overdue first.
   * @param limit - The most films to return.
   */
  public async dueForRefresh(limit: number): Promise<readonly DueFilm[]> {
    return this.repo.dueForRefresh(new Date().toISOString(), limit);
  }

  /**
   * Fetches a film's vote counts, budget and other figures again: one TMDB
   * subrequest. A failure leaves the row as it was.
   * @param film - The film to refresh.
   * @returns Whether TMDB answered.
   */
  public async refreshFigures(film: DueFilm): Promise<boolean> {
    const movie = await this.client.getMovieWithCredits(film.tmdbId);
    if (movie.ok) {
      await this.repo.updateFigures(film.imdbId, movie.value);
    }
    return movie.ok;
  }

  /**
   * Sets when the film is next due, or finishes it.
   * @param film - The film that was just refreshed.
   * @param succeeded - Whether every source answered.
   */
  public async scheduleRefresh(
    film: DueFilm,
    succeeded: boolean,
  ): Promise<void> {
    await this.repo.scheduleRefresh(
      film.imdbId,
      RefreshSchedule.next(new Date(), film.releaseDate, succeeded),
    );
  }

  /**
   * Looks for the critics score of a film that has none: at most one search.
   * A failed search leaves the row as it was, so the film's refresh does not
   * depend on an unofficial source.
   * @param imdbId - The film's IMDb id.
   */
  public async fillCriticScore(imdbId: string): Promise<void> {
    const film = await this.repo.withoutCriticScore(imdbId);
    if (!film) {
      return;
    }
    const search = await this.critics.search(film.title);
    const score = search.ok
      ? CriticMatch.score(search.value, film.title, film.releaseYear)
      : null;
    if (score !== null) {
      await this.repo.updateCriticScore(imdbId, score);
    }
  }

  /**
   * Re-parses the stored `/movie` responses into columns added after they were
   * fetched, so a new column never needs a re-fetch from TMDB. A stored body
   * that no longer parses, or a row whose update fails, is skipped.
   * @returns How many rows were updated.
   */
  public async backfillFromRawCredits(): Promise<number> {
    const stored = await this.repo.unfilledCredits();
    return stored.reduce<Promise<number>>(async (updated, row) => {
      const done = await updated;
      const movie = MovieCredits.parseStored(row.raw_credits);
      if (movie === null) {
        return done;
      }
      try {
        await this.repo.fillMissingColumns(row.imdb_id, movie);
        return done + 1;
      } catch {
        return done;
      }
    }, Promise.resolve(0));
  }

  /** Every person id credited on any found film. */
  public async referencedPeople(): Promise<Set<number>> {
    return this.repo.referencedPeople();
  }

  /**
   * The person ids credited on one film.
   * @param imdbId - The film's IMDb id.
   * @returns The ids without duplicates, empty for an unknown film.
   */
  public async peopleForMovie(imdbId: string): Promise<number[]> {
    return this.repo.peopleIdsForMovie(imdbId);
  }

  /**
   * Rescores every film as the best prestige among its cast and directors.
   * Pure database work, no TMDB subrequests.
   * @returns How many films were rescored.
   */
  public async recomputeTalentScores(): Promise<number> {
    const inputs = await this.repo.movieTalentInputs();
    const prestige = await this.prestige.prestigeById();
    await inputs.reduce<Promise<void>>(async (done, row) => {
      await done;
      const best = PersonIds.parse(row.cast_ids, row.director_ids).reduce(
        (acc, id) => Math.max(acc, prestige.get(id) ?? 0),
        0,
      );
      await this.repo.updateTalentScore(row.imdb_id, best);
    }, Promise.resolve());
    return inputs.length;
  }
}
