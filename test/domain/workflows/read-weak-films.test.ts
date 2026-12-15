/**
 * @packageDocumentation
 *
 * Tests for `read-weak-films`.
 */

import { describe, expect, it } from '@jest/globals';

import { databaseFrom } from '@/domain/db/client';
import { ReadWeakFilms } from '@/domain/workflows';
import { APP_MIGRATIONS } from '../../helpers/db/migrations';
import { sqliteD1 } from '../../helpers/db/sqlite-d1';
import { queryPlan, recordStatements } from '../../helpers/db/plans';

const seeded = () => {
  const made = sqliteD1(...APP_MIGRATIONS);
  made.raw.exec(`
    INSERT INTO tmdb_people (id, popularity, fetched_at)
    VALUES (1, 9, '2026'), (2, 1, '2026');
  `);
  const add = made.raw.prepare(
    `INSERT INTO movies (imdb_id, first_seen_at, last_seen_at) VALUES (?, '2026', '2026')`,
  );
  const film = made.raw.prepare(
    `INSERT INTO tmdb_movies (imdb_id, status, raw_response, fetched_at, vote_count, budget, cast_ids)
     VALUES (?, ?, '{}', '2026', ?, ?, ?)`,
  );
  for (const [id, status, votes, budget, cast] of [
    ['tt1', 'found', 5, null, '[2]'],
    ['tt2', 'found', null, 0, null],
    ['tt3', 'found', 100, null, '[2]'],
    ['tt4', 'found', 5, 1000, '[2]'],
    ['tt5', 'found', 5, null, '[1]'],
    ['tt6', 'not_found', null, null, null],
  ] as const) {
    add.run(id);
    film.run(id, status, votes, budget, cast);
  }
  return made;
};

describe('ReadWeakFilms', () => {
  it('lists the films with few votes, no budget and no well-known cast', async () => {
    const weak = await new ReadWeakFilms(databaseFrom(seeded().d1)).read();

    expect(weak).toEqual(new Set(['tt1', 'tt2']));
  });

  it('seeks the films by status and each person by id', async () => {
    const made = seeded();
    const recorded = recordStatements(made.d1);
    await new ReadWeakFilms(databaseFrom(recorded.d1)).read();

    const plan = queryPlan(made.raw, recorded.statements[0]!).join('\n');

    expect(plan).toContain('USING INDEX tmdb_movies_status_idx');
    expect(plan).toContain('SEARCH p USING INTEGER PRIMARY KEY');
  });
});
