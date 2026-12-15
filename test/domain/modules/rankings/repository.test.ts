/**
 * @packageDocumentation
 *
 * Tests for `repository`.
 */

import { beforeEach, describe, expect, it } from '@jest/globals';

import { databaseFrom } from '@/domain/db/client';
import { RankingRepository } from '@/domain/modules/rankings';
import { APP_MIGRATIONS, migrationSql } from '../../../helpers/db/migrations';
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
  const run = (scorer: string, input: unknown = {}) => ({
    scorer,
    version: 'v1',
    settings: 's',
    answersThrough: 0,
    input,
  });
  const all = (sql: string) => raw.prepare(sql).all();

  it('uses the newest answer and keeps the older ones', async () => {
    await repository.saveAnswer('tt1', 2, NOW);
    await repository.saveAnswer('tt1', 0, NOW);

    expect(await repository.answers()).toEqual(new Map([['tt1', 0]]));
    expect(all('SELECT answer FROM answer_events ORDER BY id')).toMatchObject([
      { answer: 2 },
      { answer: 0 },
    ]);
  });

  it('takes an answer back once, keeping it in the history', async () => {
    await repository.saveAnswer('tt1', 1, NOW);

    const first = await repository.removeAnswer('tt1', NOW);
    const second = await repository.removeAnswer('tt1', NOW);

    expect([first, second]).toEqual([true, false]);
    expect(await repository.answers()).toEqual(new Map<string, number>());
    expect(all('SELECT id FROM answer_events')).toHaveLength(2);
  });

  it('serves each scorer’s latest run and keeps the earlier ones', async () => {
    await repository.saveRun(run('a'), [{ imdbId: 'tt1', score: 1.5 }], NOW);
    await repository.saveRun(run('b'), [{ imdbId: 'tt1', score: 9 }], NOW);
    await repository.saveRun(run('a'), [{ imdbId: 'tt2', score: 3 }], NOW);

    expect(await repository.scores('a')).toEqual(new Map([['tt2', 3]]));
    expect(all('SELECT score FROM ranking_run_scores')).toHaveLength(3);
  });

  it('keeps the input, gzipped', async () => {
    const input = { rows: [[1, null]], labels: [2] };
    await repository.saveRun(run('a', input), [], NOW);

    const stored = all('SELECT input FROM ranking_runs')[0]!['input'];
    const unzipped = new Blob([
      Uint8Array.from(stored instanceof Uint8Array ? stored : []),
    ])
      .stream()
      .pipeThrough(new DecompressionStream('gzip'));

    expect(await new Response(unzipped).json()).toEqual(input);
  });

  it('keeps the history of a film that is removed', async () => {
    await repository.saveAnswer('tt1', 2, NOW);
    await repository.saveRun(run('a'), [{ imdbId: 'tt1', score: 1 }], NOW);

    raw.exec(`DELETE FROM movies WHERE imdb_id = 'tt1'`);

    expect(all('SELECT id FROM answer_events')).toHaveLength(1);
    expect(all('SELECT score FROM ranking_run_scores')).toHaveLength(1);
  });

  it.each([
    [
      'the answers',
      async (r: RankingRepository) => r.answers(),
      'USING COVERING INDEX answer_events_film_idx',
    ],
    [
      'the latest scores',
      async (r: RankingRepository) => r.scores('a'),
      'USING PRIMARY KEY (run_id=?)',
    ],
    [
      'taking back',
      async (r: RankingRepository) => r.removeAnswer('tt1', NOW),
      'answer_events_film_idx (imdb_id=?)',
    ],
  ])('reads %s through an index', async (_name, call, step) => {
    const recorded = recordStatements(d1);
    await call(new RankingRepository(databaseFrom(recorded.d1)));

    expect(queryPlan(raw, recorded.statements[0]!).join('\n')).toContain(step);
  });
});

describe('the history migration', () => {
  it('keeps the answers and scores made before it', () => {
    const at = APP_MIGRATIONS.indexOf('0022_ranking_history.sql');
    const old = sqliteD1(...APP_MIGRATIONS.slice(0, at)).raw;
    old.exec(`INSERT INTO movies (imdb_id, first_seen_at, last_seen_at)
              VALUES ('tt1', '${NOW}', '${NOW}');
              INSERT INTO film_answers VALUES ('tt1', 2, '${NOW}');
              INSERT INTO ranking_scores VALUES ('a', 'tt1', 1.5, '${NOW}')`);

    old.exec(migrationSql('0022_ranking_history.sql'));

    expect(
      old
        .prepare(
          `SELECT e.answer, r.scorer, s.score
             FROM answer_events e
             JOIN ranking_run_scores s ON s.imdb_id = e.imdb_id
             JOIN ranking_runs r ON r.id = s.run_id`,
        )
        .all(),
    ).toMatchObject([{ answer: 2, scorer: 'a', score: 1.5 }]);
  });
});
