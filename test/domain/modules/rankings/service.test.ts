/**
 * @packageDocumentation
 *
 * Tests for `service`.
 */

import { describe, expect, it } from '@jest/globals';

import { databaseFrom } from '@/domain/db/client';
import { RankingRepository, RankingsService } from '@/domain/modules/rankings';
import { APP_MIGRATIONS } from '../../../helpers/db/migrations';
import { sqliteD1 } from '../../../helpers/db/sqlite-d1';

const service = (): RankingsService => {
  const { d1, raw } = sqliteD1(...APP_MIGRATIONS);
  raw.exec(`INSERT INTO movies (imdb_id, first_seen_at, last_seen_at)
            VALUES ('tt1', '2026', '2026')`);
  return new RankingsService(new RankingRepository(databaseFrom(d1)));
};

describe('RankingsService', () => {
  it.each([
    ['want', 2],
    ['maybe', 1],
    ['skip', 0],
  ] as const)('stores %s as %i', async (name, stored) => {
    const rankings = service();
    await rankings.answer('tt1', name);

    expect(await rankings.answers()).toEqual(new Map([['tt1', stored]]));
  });

  it('takes an answer back', async () => {
    const rankings = service();
    await rankings.answer('tt1', 'want');

    expect(await rankings.retract('tt1')).toBe(true);
    expect(await rankings.answers()).toEqual(new Map<string, number>());
  });

  it('records a scorer’s scores', async () => {
    const rankings = service();
    await rankings.record('a', [{ imdbId: 'tt1', score: 4 }]);

    expect(await rankings.scores('a')).toEqual(new Map([['tt1', 4]]));
  });
});
