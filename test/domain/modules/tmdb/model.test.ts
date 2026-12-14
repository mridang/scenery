import { describe, expect, it } from '@jest/globals';

import {
  MovieCredits,
  PersonIds,
  RefreshSchedule,
  CriticMatch,
} from '@/domain/modules/tmdb';

describe('MovieCredits.columns', () => {
  it('derives directors, the five top-billed cast, ids and companies', () => {
    const columns = MovieCredits.columns({
      credits: {
        cast: Array.from({ length: 7 }, (_, index) => ({
          id: index + 1,
          name: `Actor ${index + 1}`,
          character: `Role ${index + 1}`,
        })),
        crew: [
          { id: 100, job: 'Director', name: 'Ann' },
          { id: 101, job: 'Director', name: 'Bob' },
          { id: 102, job: 'Producer', name: 'Cy' },
        ],
      },
      production_companies: [{ id: 9, name: 'Studio' }, { name: 'No id' }],
    });

    expect(columns.director).toBe('Ann, Bob');
    expect(columns.director_ids).toBe('[100,101]');
    expect(columns.cast_ids).toBe('[1,2,3,4,5]');
    expect(JSON.parse(columns.top_cast ?? '[]')).toHaveLength(5);
    expect(columns.production_companies).toBe('[{"id":9,"name":"Studio"}]');
  });

  it('gives null columns for a film with no credits', () => {
    expect(MovieCredits.columns({})).toEqual({
      director: null,
      top_cast: null,
      cast_ids: null,
      director_ids: null,
      production_companies: null,
    });
  });
});

describe('PersonIds.parse', () => {
  it('joins the id lists of every non-null column', () => {
    expect(PersonIds.parse('[1,2]', null, '[3]')).toEqual([1, 2, 3]);
  });

  it('skips a column that is not JSON or not an array of numbers', () => {
    expect(PersonIds.parse('nope', '["a"]', '[4]')).toEqual([4]);
  });
});

describe('RefreshSchedule.next', () => {
  const now = new Date('2026-07-31T00:00:00.000Z');

  it.each([
    ['a recent release', '2026-07-15', true, '2026-08-03T00:00:00.000Z'],
    ['an unreleased film', '2026-09-01', true, '2026-08-03T00:00:00.000Z'],
    ['no release date', null, true, '2026-08-03T00:00:00.000Z'],
    ['30 days after release', '2026-07-01', true, null],
    ['a failed attempt', '2026-01-01', false, '2026-08-01T00:00:00.000Z'],
  ])('schedules %s', (_name, released, succeeded, next) => {
    expect(RefreshSchedule.next(now, released, succeeded)).toBe(next);
  });
});

describe('CriticMatch.score', () => {
  const movie = {
    title: 'Amélie',
    releaseYear: 2001,
    type: 'movie',
    rottenTomatoes: { criticsScore: 90 },
  };

  it.each([
    ['the same film, spelled plainly', [movie], 90],
    ['another year', [{ ...movie, releaseYear: 1987 }], null],
    ['a neighbouring year', [{ ...movie, releaseYear: 2000 }], 90],
    [
      'a neighbouring year when the year itself has no score',
      [
        { ...movie, rottenTomatoes: null },
        { ...movie, releaseYear: 2000 },
      ],
      null,
    ],
    [
      'a namesake without a score',
      [movie, { ...movie, rottenTomatoes: null }],
      90,
    ],
    ['a series', [{ ...movie, type: 'tv' }], null],
    ['two scored films alike', [movie, movie], null],
    ['a film with no score', [{ ...movie, rottenTomatoes: null }], null],
  ])('reads %s', (_name, hits, score) => {
    expect(CriticMatch.score({ hits }, 'AMELIE', 2001)).toBe(score);
  });
});
