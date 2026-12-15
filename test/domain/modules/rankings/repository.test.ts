/**
 * @packageDocumentation
 *
 * Tests for `repository`.
 */

import { beforeEach, describe, expect, it } from '@jest/globals';

import { databaseFrom } from '@/domain/db/client';
import { RankingRepository } from '@/domain/modules/rankings';
import { APP_MIGRATIONS } from '../../../helpers/db/migrations';
import { sqliteD1 } from '../../../helpers/db/sqlite-d1';
import { queryPlan, recordStatements } from '../../../helpers/db/plans';
import type { DatabaseSync } from 'node:sqlite';

let d1: D1Database;
let raw: DatabaseSync;
let repository: RankingRepository;

const NOW = '2026-06-01T00:00:00Z';

beforeEach(async () => {
  ({ d1, raw } = sqliteD1(...APP_MIGRATIONS));
  raw.exec(`INSERT INTO movies (imdb_id, first_seen_at, last_seen_at)
            VALUES ('tt1', '${NOW}', '${NOW}'), ('tt2', '${NOW}', '${NOW}')`);
  repository = new RankingRepository(databaseFrom(d1));
});

describe('RankingRepository', () => {
  it('replaces an answer', async () => {
    await repository.saveAnswer('tt1', 2, NOW);
    await repository.saveAnswer('tt1', 0, NOW);

    expect(await repository.answers()).toEqual(new Map([['tt1', 0]]));
  });

  it('removes an answer once', async () => {
    await repository.saveAnswer('tt1', 1, NOW);

    const first = await repository.removeAnswer('tt1');
    const second = await repository.removeAnswer('tt1');

    expect([first, second]).toEqual([true, false]);
  });

  it('refuses an answer for a film the catalog does not have', async () => {
    await expect(repository.saveAnswer('tt9', 1, NOW)).rejects.toThrow();
  });

  it('keeps each scorer’s scores apart and replaces them', async () => {
    await repository.saveScores('a', [{ imdbId: 'tt1', score: 1.5 }], NOW);
    await repository.saveScores('b', [{ imdbId: 'tt1', score: 9 }], NOW);
    await repository.saveScores(
      'a',
      [
        { imdbId: 'tt1', score: -2.25 },
        { imdbId: 'tt2', score: 3 },
      ],
      NOW,
    );

    expect(await repository.scores('a')).toEqual(
      new Map([
        ['tt1', -2.25],
        ['tt2', 3],
      ]),
    );
  });

  it('reads one scorer through the primary key', async () => {
    const recorded = recordStatements(d1);
    await new RankingRepository(databaseFrom(recorded.d1)).scores('a');

    const plan = queryPlan(raw, recorded.statements[0]!).join('\n');

    expect(plan).toContain('USING PRIMARY KEY (scorer=?)');
    expect(plan).not.toContain('TEMP B-TREE');
  });

  it('removes an answer through the primary key', async () => {
    const recorded = recordStatements(d1);
    await new RankingRepository(databaseFrom(recorded.d1)).removeAnswer('tt1');

    expect(queryPlan(raw, recorded.statements[0]!).join('\n')).toContain(
      'USING PRIMARY KEY (imdb_id=?)',
    );
  });
});
