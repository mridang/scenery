/**
 * @packageDocumentation
 *
 * Tests for `read-ranking-films`.
 */

import { describe, expect, it } from '@jest/globals';

import { databaseFrom } from '@/domain/db/client';
import { ReadRankingFilms } from '@/domain/workflows';
import { APP_MIGRATIONS } from '../../helpers/db/migrations';
import { sqliteD1 } from '../../helpers/db/sqlite-d1';
import { queryPlan, recordStatements } from '../../helpers/db/plans';

const seeded = () => {
  const made = sqliteD1(...APP_MIGRATIONS);
  made.raw.exec(`
    INSERT INTO movies (imdb_id, first_seen_at, last_seen_at)
    VALUES ('tt1', '2026', '2026'), ('tt2', '2026', '2026');
    INSERT INTO tmdb_movies (imdb_id, status, raw_response, fetched_at,
      production_companies, genre_ids, cast_ids, director_ids)
    VALUES ('tt1', 'found', '{}', '2026', '[{"id":41077}]', '[18]', '[1,2]', 'broken'),
           ('tt2', 'not_found', '{}', '2026', NULL, NULL, NULL, NULL);
    INSERT INTO tmdb_people (id, popularity, prestige_score, fetched_at)
    VALUES (1, 3.5, 2, '2026');
  `);
  return made;
};

describe('ReadRankingFilms', () => {
  it('reads found films with their lists parsed and the studio judged', async () => {
    const films = await new ReadRankingFilms(databaseFrom(seeded().d1)).films();

    expect(films).toHaveLength(1);
    expect(films[0]).toMatchObject({
      imdbId: 'tt1',
      prestige: true,
      genreIds: [18],
      castIds: [1, 2],
      directorIds: [],
    });
  });

  it('reads the people', async () => {
    const reader = new ReadRankingFilms(databaseFrom(seeded().d1));

    expect(await reader.people()).toEqual([
      { id: 1, popularity: 3.5, prestigeScore: 2 },
    ]);
  });

  it('finds the films through the status index', async () => {
    const made = seeded();
    const recorded = recordStatements(made.d1);
    await new ReadRankingFilms(databaseFrom(recorded.d1)).films();

    expect(queryPlan(made.raw, recorded.statements[0]!).join('\n')).toContain(
      'USING INDEX tmdb_movies_status_idx',
    );
  });
});
