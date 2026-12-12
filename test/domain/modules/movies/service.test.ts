/**
 * @packageDocumentation
 *
 * Tests for the movies service.
 */

import { beforeEach, describe, expect, it } from '@jest/globals';

import { databaseFrom } from '@/domain/db/client';
import { MovieRepository, MoviesService } from '@/domain/modules/movies';
import { APP_MIGRATIONS } from '../../../helpers/db/migrations';
import { sqliteD1 } from '../../../helpers/db/sqlite-d1';
import type { DatabaseSync } from 'node:sqlite';

let raw: DatabaseSync;
let movies: MoviesService;

beforeEach(() => {
  const built = sqliteD1(...APP_MIGRATIONS);
  raw = built.raw;
  movies = new MoviesService(new MovieRepository(databaseFrom(built.d1)));
});

describe('MoviesService.recordRelease', () => {
  it('creates the film and its release', async () => {
    await movies.recordRelease(
      1,
      {
        externalId: 'p1',
        imdbId: 'tt1',
        title: 'A 2026',
        url: 'https://example.test/p1',
        postHtml: '<p/>',
      },
      '2026-06-08T00:00:00Z',
    );

    expect(raw.prepare('SELECT imdb_id FROM movies').all()).toEqual([
      { imdb_id: 'tt1' },
    ]);
    expect(raw.prepare('SELECT title FROM releases').all()).toEqual([
      { title: 'A 2026' },
    ]);
  });
});
