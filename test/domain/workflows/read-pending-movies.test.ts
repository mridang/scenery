import { beforeEach, describe, expect, it } from '@jest/globals';

import { databaseFrom } from '@/domain/db/client';
import { compareText } from '@/domain/format';
import { ReadPendingMovies } from '@/domain/workflows';
import { APP_MIGRATIONS } from '../../helpers/db/migrations';
import { sqliteD1 } from '../../helpers/db/sqlite-d1';
import type { Database } from '@/domain/db/client';
import type { DatabaseSync } from 'node:sqlite';

let raw: DatabaseSync;
let db: Database;

beforeEach(() => {
  const built = sqliteD1(...APP_MIGRATIONS);
  raw = built.raw;
  db = databaseFrom(built.d1);
  for (const id of ['tt1', 'tt2', 'tt3', 'tt4']) {
    raw.exec(
      `INSERT INTO movies (imdb_id, first_seen_at, last_seen_at) VALUES ('${id}', 'x', 'x')`,
    );
  }
  const tmdb = (id: string, status: string): void =>
    raw.exec(
      `INSERT INTO tmdb_movies (imdb_id, status, raw_response, fetched_at) VALUES ('${id}', '${status}', '{}', 'x')`,
    );
  tmdb('tt2', 'found');
  tmdb('tt3', 'error');
  tmdb('tt4', 'not_found');
});

describe('readPendingMovies', () => {
  it('lists the films with no TMDB row or a failed one, and leaves settled verdicts', async () => {
    const pending = await new ReadPendingMovies(db).read(10);

    expect(pending.toSorted(compareText)).toEqual(['tt1', 'tt3']);
  });

  it('stops at the limit', async () => {
    expect(await new ReadPendingMovies(db).read(1)).toHaveLength(1);
  });
});
