/**
 * @packageDocumentation
 *
 * Tests for the movies repository.
 */

import { beforeEach, describe, expect, it } from '@jest/globals';
import { databaseFrom } from '@/domain/db/client';

import { MovieRepository } from '@/domain/modules/movies';
import { SourcesRepository } from '@/domain/modules/sources';
import { APP_MIGRATIONS } from '../../../helpers/db/migrations';
import { sqliteD1 } from '../../../helpers/db/sqlite-d1';
import type { Database } from '@/domain/db/client';
import type { ReleaseInput } from '@/domain/modules/movies';
import type { DatabaseSync, SQLOutputValue } from 'node:sqlite';

/**
 * Runs against a SQLite-backed D1 stand-in with the migrations applied, so it
 * exercises the actual ON CONFLICT upsert semantics and the seeded `scnsrc`
 * source.
 */
let d1: D1Database;
let raw: DatabaseSync;
let db: Database;

beforeEach(async () => {
  const built = sqliteD1(...APP_MIGRATIONS);
  d1 = built.d1;
  raw = built.raw;
  db = databaseFrom(d1);
});

describe('MovieRepository (SQLite-backed D1)', () => {
  it('has says whether the film is in the catalog', async () => {
    await d1
      .prepare(
        `INSERT INTO movies (imdb_id, first_seen_at, last_seen_at) VALUES ('tt1', '2026', '2026')`,
      )
      .run();
    const repo = new MovieRepository(db);

    expect(await repo.has('tt1')).toBe(true);
    expect(await repo.has('tt2')).toBe(false);
  });

  it('upserts movie + release and dedupes on re-scrape', async () => {
    const repo = new MovieRepository(db);

    const source = await new SourcesRepository(db).findSource('scnsrc');
    expect(source).not.toBeNull();
    const sourceId = source!.id;

    const release: ReleaseInput = {
      externalId: 'post-1',
      imdbId: 'tt1234567',
      title: 'Test Movie 2026 1080p',
      url: 'https://example.test/post-1',
      postHtml: '<article>first</article>',
    };

    await repo.upsertRelease(sourceId, release, '2026-06-08T00:00:00Z');
    // Re-scrape: same (source_id, external_id) and same imdb_id must
    // update both rows in place rather than insert duplicates.
    await repo.upsertRelease(
      sourceId,
      { ...release, title: 'Test Movie 2026 2160p' },
      '2026-06-09T00:00:00Z',
    );

    const movies = await d1
      .prepare('SELECT imdb_id, first_seen_at, last_seen_at FROM movies')
      .all();
    expect(movies.results).toHaveLength(1);
    expect(movies.results[0]).toMatchObject({
      imdb_id: 'tt1234567',
      first_seen_at: '2026-06-08T00:00:00Z',
      last_seen_at: '2026-06-09T00:00:00Z',
    });

    const releases = await d1
      .prepare('SELECT title, first_seen_at, last_seen_at FROM releases')
      .all();
    expect(releases.results).toHaveLength(1);
    expect(releases.results[0]).toMatchObject({
      title: 'Test Movie 2026 2160p',
      first_seen_at: '2026-06-08T00:00:00Z',
      last_seen_at: '2026-06-09T00:00:00Z',
    });
  });
});

describe('MovieRepository.upsertRelease and movies.newest_posted_at', () => {
  const release = (externalId: string, postedAt?: string): ReleaseInput => ({
    externalId,
    imdbId: 'tt8000001',
    title: externalId,
    url: `https://example.test/${externalId}`,
    postHtml: '<p/>',
    postedAt,
  });
  const newest = (): SQLOutputValue | undefined =>
    raw
      .prepare(
        `SELECT newest_posted_at AS n FROM movies WHERE imdb_id = 'tt8000001'`,
      )
      .get()?.['n'];

  it('holds the newest release time of the movie', async () => {
    const repo = new MovieRepository(db);
    const sourceId = (await new SourcesRepository(db).findSource('scnsrc'))!.id;
    await repo.upsertRelease(
      sourceId,
      release('a', '2026-06-01T00:00:00Z'),
      '2026-06-09T00:00:00Z',
    );
    expect(newest()).toBe('2026-06-01T00:00:00Z');
    await repo.upsertRelease(
      sourceId,
      release('b', '2026-06-05T00:00:00Z'),
      '2026-06-09T00:00:00Z',
    );
    expect(newest()).toBe('2026-06-05T00:00:00Z');
  });

  it('falls back to first_seen_at for a release without a date', async () => {
    const repo = new MovieRepository(db);
    const sourceId = (await new SourcesRepository(db).findSource('scnsrc'))!.id;
    await repo.upsertRelease(sourceId, release('a'), '2026-06-09T00:00:00Z');
    expect(newest()).toBe('2026-06-09T00:00:00Z');
  });

  it('follows a re-scrape that moves posted_at back', async () => {
    const repo = new MovieRepository(db);
    const sourceId = (await new SourcesRepository(db).findSource('scnsrc'))!.id;
    await repo.upsertRelease(
      sourceId,
      release('a', '2026-06-05T00:00:00Z'),
      '2026-06-09T00:00:00Z',
    );
    await repo.upsertRelease(
      sourceId,
      release('a', '2026-06-02T00:00:00Z'),
      '2026-06-10T00:00:00Z',
    );
    expect(newest()).toBe('2026-06-02T00:00:00Z');
  });
});
