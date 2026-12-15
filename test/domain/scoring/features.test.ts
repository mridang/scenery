/**
 * @packageDocumentation
 *
 * Tests for `features`.
 */

import { describe, expect, it } from '@jest/globals';

import { FilmFeatures } from '@/domain/scoring';
import type { ScoringFilm } from '@/domain/scoring';

const film = (over: Partial<ScoringFilm> = {}): ScoringFilm => ({
  imdbId: 'tt1',
  voteAverage: 7,
  voteCount: 10,
  imdbRating: null,
  imdbVotes: null,
  rtScore: 80,
  metacriticScore: null,
  budget: 0,
  runtime: 0,
  popularity: 2,
  talentScore: 1,
  prestige: true,
  releaseDate: '2026-01-01',
  omdbFetchedAt: '2026-01-02T00:00:00',
  originalLanguage: 'de',
  genreIds: [18],
  castIds: [1, 2],
  directorIds: [3],
  ...over,
});

const people = [
  { id: 1, popularity: 4, prestigeScore: 2 },
  { id: 2, popularity: 2, prestigeScore: null },
];

const rowOf = (
  subject: ScoringFilm,
  others: ScoringFilm[] = [],
  answers = new Map<string, number>(),
) =>
  new FilmFeatures(
    [subject, ...others],
    people,
    new Date('2026-01-11T00:00:00Z'),
  ).matrix([subject.imdbId], answers)[0]!;

describe('FilmFeatures', () => {
  it('builds the facts of a film, with null for what is unknown', () => {
    expect(rowOf(film()).slice(0, 26)).toEqual([
      7,
      10,
      null,
      null,
      80,
      null,
      0,
      1,
      0,
      null,
      null,
      2,
      1,
      1,
      4,
      3,
      2,
      null,
      null,
      null,
      10,
      -1 + 2,
      0,
      0,
      0,
      0,
    ]);
  });

  it('has 52 columns', () => {
    expect(rowOf(film())).toHaveLength(52);
  });

  it('has no average rating for a film nobody voted on', () => {
    expect(rowOf(film({ voteCount: 0 }))[0]).toBeNull();
  });

  it('counts other answered films by the same director and cast', () => {
    const other = film({ imdbId: 'tt2', castIds: [2], directorIds: [3] });

    expect(rowOf(film(), [other], new Map([['tt2', 2]])).slice(-4)).toEqual([
      1, 2, 1, 2,
    ]);
  });

  it('never counts a film’s own answer', () => {
    expect(rowOf(film(), [], new Map([['tt1', 2]])).slice(-4)).toEqual([
      0,
      null,
      0,
      null,
    ]);
  });

  it('refuses a film it does not know', () => {
    expect(() =>
      new FilmFeatures([], [], new Date()).matrix(
        ['tt9'],
        new Map<string, number>(),
      ),
    ).toThrow('Unknown film tt9');
  });
});
