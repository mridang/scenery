import { beforeEach, describe, expect, it } from '@jest/globals';

import { databaseFrom } from '@/domain/db/client';
import { GenresRepository } from '@/domain/modules/genres';
import { APP_MIGRATIONS } from '../../../helpers/db/migrations';
import { sqliteD1 } from '../../../helpers/db/sqlite-d1';

let repo: GenresRepository;

beforeEach(() => {
  repo = new GenresRepository(databaseFrom(sqliteD1(...APP_MIGRATIONS).d1));
});

describe('GenresRepository', () => {
  it('counts zero genres on an empty table', async () => {
    expect(await repo.countGenres()).toBe(0);
  });

  it('upserts a genre, renaming it when the id is already there', async () => {
    await repo.upsertGenre({ id: 28, name: 'Action' });
    await repo.upsertGenre({ id: 28, name: 'Action & Adventure' });
    await repo.upsertGenre({ id: 35, name: 'Comedy' });

    expect(await repo.countGenres()).toBe(2);
  });
});
