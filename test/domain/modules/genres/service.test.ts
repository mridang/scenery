import { beforeEach, describe, expect, it } from '@jest/globals';

import { databaseFrom } from '@/domain/db/client';
import { GenresRepository, GenresService } from '@/domain/modules/genres';
import { APP_MIGRATIONS } from '../../../helpers/db/migrations';
import { sqliteD1 } from '../../../helpers/db/sqlite-d1';
import type { Result } from '@/domain/http/client';
import type { GenreSource, TmdbGenre } from '@/domain/modules/genres';
import type { DatabaseSync } from 'node:sqlite';

const GENRES_ERROR = /tmdb genres: http 500/u;

let raw: DatabaseSync;
let repo: GenresRepository;

beforeEach(() => {
  const built = sqliteD1(...APP_MIGRATIONS);
  raw = built.raw;
  repo = new GenresRepository(databaseFrom(built.d1));
});

/** A genre source that answers with the given result and counts its calls. */
class FakeSource implements GenreSource {
  public calls = 0;

  public constructor(private readonly result: Result<TmdbGenre[]>) {}

  public readonly getMovieGenres = async (): Promise<Result<TmdbGenre[]>> => {
    this.calls += 1;
    return this.result;
  };
}

const answer = (genres: TmdbGenre[]): Result<TmdbGenre[]> => ({
  ok: true,
  value: genres,
  raw: '{}',
  status: 200,
});

const stored = (): unknown[] =>
  raw.prepare('SELECT id, name FROM tmdb_genres ORDER BY id').all();

describe('GenresService.refresh', () => {
  it('throws when the genre fetch fails and stores nothing', async () => {
    const source = new FakeSource({
      ok: false,
      error: 'http 500',
      raw: '',
      status: 500,
    });

    await expect(new GenresService(source, repo).refresh()).rejects.toThrow(
      GENRES_ERROR,
    );
    expect(stored()).toEqual([]);
  });

  it('stores every genre and returns the count', async () => {
    const source = new FakeSource(
      answer([
        { id: 35, name: 'Comedy' },
        { id: 28, name: 'Action' },
      ]),
    );

    const written = await new GenresService(source, repo).refresh();

    expect(written).toBe(2);
    expect(stored()).toEqual([
      { id: 28, name: 'Action' },
      { id: 35, name: 'Comedy' },
    ]);
  });
});

describe('GenresService.ensure', () => {
  it('fetches the dictionary when the table is empty', async () => {
    const source = new FakeSource(answer([{ id: 28, name: 'Action' }]));

    await new GenresService(source, repo).ensure();

    expect(source.calls).toBe(1);
    expect(stored()).toEqual([{ id: 28, name: 'Action' }]);
  });

  it('does not call TMDB when genres are already stored', async () => {
    await repo.upsertGenre({ id: 18, name: 'Drama' });
    const source = new FakeSource(answer([{ id: 28, name: 'Action' }]));

    await new GenresService(source, repo).ensure();

    expect(source.calls).toBe(0);
    expect(stored()).toEqual([{ id: 18, name: 'Drama' }]);
  });
});
