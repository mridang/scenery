/**
 * @packageDocumentation
 *
 * The rules a `list_movies` call filters the catalogue by. Each rule is a method,
 * so a call reads as the list of rules it applies.
 */

import type { ScoredMovie } from '@/domain/workflows';

/** The filters a call asks for; a missing one keeps every movie. */
export interface MovieFilters {
  /** Only movies first posted within this many milliseconds of now. */
  readonly sinceMs?: number;
  /** Words to find in the title, lower case. */
  readonly title?: string;
  /** A genre name, lower case. */
  readonly genre?: string;
  /** The smallest score. */
  readonly minScore?: number;
  /** The smallest talent score. */
  readonly minTalent?: number;
}

/** Decides which scored movies a call keeps. */
export class MovieFilter {
  /**
   * Make the filter.
   *
   * @param filters - the filters the call asks for
   * @param now - the time to measure the window from, in milliseconds
   */
  public constructor(
    private readonly filters: Readonly<MovieFilters>,
    private readonly now: number,
  ) {}

  /**
   * Whether a movie passes every filter.
   *
   * @param movie - the scored movie
   * @returns true when the movie is kept
   */
  public keeps(movie: Readonly<ScoredMovie>): boolean {
    return [
      this.inWindow(movie),
      this.hasTitle(movie),
      this.hasGenre(movie),
      this.hasScore(movie),
      this.hasTalent(movie),
    ].every(Boolean);
  }

  /**
   * Whether the movie was first posted inside the window.
   *
   * @param movie - the scored movie
   * @returns true when it passes
   */
  private inWindow(movie: Readonly<ScoredMovie>): boolean {
    const { sinceMs } = this.filters;
    if (sinceMs === undefined) {
      return true;
    }
    const seen = Date.parse(
      movie.row.first_posted_at ?? movie.row.first_seen_at,
    );
    return seen >= this.now - sinceMs;
  }

  /**
   * Whether the title contains the words asked for.
   *
   * @param movie - the scored movie
   * @returns true when it passes
   */
  private hasTitle(movie: Readonly<ScoredMovie>): boolean {
    const { title } = this.filters;
    if (title === undefined) {
      return true;
    }
    return (movie.row.tmdb_title ?? '').toLowerCase().includes(title);
  }

  /**
   * Whether the movie has the genre asked for.
   *
   * @param movie - the scored movie
   * @returns true when it passes
   */
  private hasGenre(movie: Readonly<ScoredMovie>): boolean {
    const { genre } = this.filters;
    return (
      genre === undefined ||
      movie.genres.some((name) => name.toLowerCase() === genre)
    );
  }

  /**
   * Whether the score reaches the minimum.
   *
   * @param movie - the scored movie
   * @returns true when it passes
   */
  private hasScore(movie: Readonly<ScoredMovie>): boolean {
    return movie.score >= (this.filters.minScore ?? 0);
  }

  /**
   * Whether the talent score reaches the minimum.
   *
   * @param movie - the scored movie
   * @returns true when it passes
   */
  private hasTalent(movie: Readonly<ScoredMovie>): boolean {
    const { minTalent } = this.filters;
    return (
      minTalent === undefined || (movie.row.talent_score ?? 0) >= minTalent
    );
  }
}
