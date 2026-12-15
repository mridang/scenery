/**
 * @packageDocumentation
 *
 * Turns films into the rows of numbers a ranker learns from: the film's own
 * facts, how well known its cast and director are, and how the owner answered
 * other films by the same people. Null is a missing value.
 */

import type { ScoringFilm, ScoringPerson } from './film';

/** The languages that get a column of their own. */
const LANGUAGES: readonly string[] = ['en', 'fr', 'es', 'hi', 'ko', 'ja'];

/** TMDB's genre ids, one column each. */
const GENRES: readonly number[] = [
  12, 14, 16, 18, 27, 28, 35, 36, 37, 53, 80, 99, 878, 9648, 10_402, 10_749,
  10_751, 10_752, 10_770,
];

/** Cast members past the fifth say little about a film. */
const BILLED = 5;

/** One day, in milliseconds. */
const DAY_MS = 86_400_000;

/** A timestamp that says which time zone it is in. */
const ZONED = /(?:Z|[+-]\d{2}:?\d{2})$/u;

/** A date with no time, which already reads as UTC. */
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/u;

/** Builds feature rows over one set of films. */
export class FilmFeatures {
  private readonly films: ReadonlyMap<string, ScoringFilm>;

  private readonly people: ReadonlyMap<number, ScoringPerson>;

  /**
   * @param films - Every film a row may be asked for.
   * @param people - The people credited on them, as far as they are known.
   * @param now - What ages are measured from.
   */
  public constructor(
    films: readonly ScoringFilm[],
    people: readonly ScoringPerson[],
    private readonly now: Date,
  ) {
    this.films = new Map(films.map((film) => [film.imdbId, film]));
    this.people = new Map(people.map((person) => [person.id, person]));
  }

  /**
   * One row per film.
   *
   * @param imdbIds - The films, all of which must be known.
   * @param answers - The owner's answer by film. A film's own answer never
   * enters its row.
   */
  public matrix(
    imdbIds: readonly string[],
    answers: ReadonlyMap<string, number>,
  ): (number | null)[][] {
    const answered = [...answers].flatMap(([imdbId, answer]) => {
      const film = this.films.get(imdbId);
      return film ? [{ film, answer }] : [];
    });
    return imdbIds.map((imdbId) => {
      const film = this.films.get(imdbId);
      if (!film) {
        throw new Error(`Unknown film ${imdbId}`);
      }
      const others = answered.filter((each) => each.film.imdbId !== imdbId);
      return [
        ...this.facts(film),
        ...this.history(others, film.directorIds, (other) => other.directorIds),
        ...this.history(others, film.castIds.slice(0, BILLED), (other) =>
          other.castIds.slice(0, BILLED),
        ),
      ];
    });
  }

  /** The columns that depend on no answer. */
  private facts(film: ScoringFilm): (number | null)[] {
    const votes = film.voteCount ?? 0;
    const released = this.time(film.releaseDate);
    return [
      votes ? film.voteAverage : null,
      votes,
      film.imdbRating,
      film.imdbVotes,
      film.rtScore,
      film.metacriticScore,
      film.imdbRating === null ? 0 : 1,
      film.rtScore === null ? 0 : 1,
      film.metacriticScore === null ? 0 : 1,
      film.budget === 0 ? null : film.budget,
      film.runtime === 0 ? null : film.runtime,
      film.popularity,
      film.talentScore,
      film.prestige ? 1 : 0,
      ...this.starPower(film.castIds.slice(0, BILLED)),
      ...this.starPower(film.directorIds.slice(0, 1)),
      this.days(released, this.now.getTime()),
      this.days(released, this.time(film.omdbFetchedAt)),
      ...LANGUAGES.map((code) => (film.originalLanguage === code ? 1 : 0)),
      LANGUAGES.includes(film.originalLanguage ?? '') ? 0 : 1,
      ...GENRES.map((genre) => (film.genreIds.includes(genre) ? 1 : 0)),
    ];
  }

  /** The highest and mean popularity, and the highest prestige, of these people. */
  private starPower(ids: readonly number[]): (number | null)[] {
    const known = ids.flatMap((id) => {
      const person = this.people.get(id);
      return person ? [person] : [];
    });
    if (known.length === 0) {
      return [null, null, null];
    }
    const popularity = known.map((person) => person.popularity ?? 0);
    return [
      Math.max(...popularity),
      popularity.reduce((sum, value) => sum + value, 0) / known.length,
      Math.max(...known.map((person) => person.prestigeScore ?? 0)),
    ];
  }

  /** How many answered films share one of these people, and their mean answer. */
  private history(
    answered: readonly { film: ScoringFilm; answer: number }[],
    ids: readonly number[],
    idsOf: (film: ScoringFilm) => readonly number[],
  ): (number | null)[] {
    const mine = new Set(ids);
    const shared = answered.filter(({ film }) =>
      idsOf(film).some((id) => mine.has(id)),
    );
    const total = shared.reduce((sum, each) => sum + each.answer, 0);
    return [shared.length, shared.length > 0 ? total / shared.length : null];
  }

  /** A date or timestamp as milliseconds; UTC where it names no zone. */
  private time(text: string | null): number | null {
    if (!text) {
      return null;
    }
    const zoned = DATE_ONLY.test(text) || ZONED.test(text) ? text : `${text}Z`;
    const value = Date.parse(zoned);
    return Number.isNaN(value) ? null : value;
  }

  /** The days from one time to another, or null when either is unknown. */
  private days(start: number | null, end: number | null): number | null {
    return start === null || end === null ? null : (end - start) / DAY_MS;
  }
}
