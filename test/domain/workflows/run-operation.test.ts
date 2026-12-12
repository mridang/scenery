import { beforeEach, describe, expect, it } from '@jest/globals';
import { z } from 'zod';

import { databaseFrom } from '@/domain/db/client';
import { MovieRepository } from '@/domain/modules/movies';
import {
  OperationRepository,
  OperationsService,
} from '@/domain/modules/operations';
import { RunOperation } from '@/domain/workflows';
import { APP_MIGRATIONS } from '../../helpers/db/migrations';
import { sqliteD1 } from '../../helpers/db/sqlite-d1';
import type { OperationDeps, OperationRequest } from '@/domain/workflows';

const calls: string[] = [];
let deps: OperationDeps;

const result = z.record(z.string(), z.unknown());

/** The operation as logged, with its result read back as an object. */
async function run(request: OperationRequest) {
  const row = await new RunOperation(deps).run(request);
  return {
    status: row.status,
    result: result.parse(JSON.parse(row.result ?? '{}')),
  };
}

beforeEach(async () => {
  calls.length = 0;
  const built = sqliteD1(...APP_MIGRATIONS);
  const db = databaseFrom(built.d1);
  const old = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
  await new MovieRepository(db).upsertRelease(
    1,
    {
      externalId: 'a',
      imdbId: 'tt1',
      title: 'a',
      url: 'u',
      postHtml: '',
      postedAt: old,
    },
    old,
  );
  deps = {
    db,
    operations: new OperationsService(new OperationRepository(db)),
    sources: {
      slugs: () => ['scnsrc', 'ddlvalley'],
      scrapePage: async (slug, page) => {
        calls.push(`scrape:${slug}:${page}`);
        if (slug === 'ddlvalley') {
          throw new Error('blocked');
        }
        return {
          sourceId: 1,
          releases: [],
          result: { pageNumber: page, attemptNumber: 1, status: 'success' },
        };
      },
    },
    movies: { recordRelease: async () => undefined },
    genres: {
      ensure: async () => {
        calls.push('enrich');
      },
    },
    tmdb: {
      enrichMovie: async () => 'found',
      backfillFromRawCredits: async () => 0,
      recomputeTalentScores: async () => 4,
    },
    people: {
      listPendingIds: async () => [7],
      enrichOne: async () => true,
    },
    omdb: {
      sweepPending: async (limit) => ({
        scanned: limit,
        found: 1,
        notFound: 2,
        errored: 3,
      }),
    },
    torrents: {
      lookupMany: async (request) => {
        calls.push(
          `torrents:${request.imdbIds.join(',')}:${request.providers.length}`,
        );
        return {
          scanned: request.imdbIds.length,
          success: 0,
          empty: 0,
          errors: 0,
          totalStored: 0,
          skippedTooFresh: request.skippedTooFresh,
          byProvider: {},
          exhausted: false,
        };
      },
    },
    torrentProviders: {
      forOperator: (names) =>
        (names ?? ['apibay', 'torrentio', 'apibay']).map((name) => ({
          name: name === 'torrentio' ? 'torrentio' : 'apibay',
          search: async () => ({
            status: 'empty',
            torrents: [],
            rawResponse: '',
          }),
        })),
    },
    notify: {
      start: async () => ({ instance_id: 'inst-1', status: 'queued' }),
    },
  };
});

const pipeline = (
  parameters: Partial<
    Extract<OperationRequest, { type: 'pipeline_run' }>['parameters']
  >,
): OperationRequest => ({
  type: 'pipeline_run',
  parameters: {
    backfill_pages: 0,
    steps: ['scrape', 'enrich', 'torrents'],
    ...parameters,
  },
});

describe('runOperation', () => {
  it('sweeps OMDB for the limit asked and reports it in snake_case', async () => {
    expect(
      await run({ type: 'omdb_backfill', parameters: { limit: 9 } }),
    ).toEqual({
      status: 'succeeded',
      result: { limit: 9, scanned: 9, found: 1, not_found: 2, errored: 3 },
    });
  });

  it('starts the notify workflow and reports its instance', async () => {
    expect(await run({ type: 'push_trigger', parameters: {} })).toEqual({
      status: 'succeeded',
      result: { instance_id: 'inst-1', status: 'queued' },
    });
  });

  it('logs a failed operation with its error', async () => {
    deps = {
      ...deps,
      notify: {
        start: async () => {
          throw new Error('no workflow');
        },
      },
    };
    expect(await run({ type: 'push_trigger', parameters: {} })).toEqual({
      status: 'failed',
      result: { error: 'no workflow' },
    });
  });

  it('runs every step of a pipeline by default, on page 1 of every source', async () => {
    const { result: outcome } = await run(pipeline({}));
    expect(calls).toEqual([
      'scrape:scnsrc:1',
      'scrape:ddlvalley:1',
      'enrich',
      'torrents:tt1:3',
    ]);
    expect(outcome).toMatchObject({
      sources: ['scnsrc', 'ddlvalley'],
      enrich: { movies: 1, people: 1, talent_scored: 4 },
      torrents: { scanned: 1 },
    });
    expect(typeof outcome['started_at']).toBe('string');
    expect(typeof outcome['finished_at']).toBe('string');
  });

  it('keeps going when one source fails, and says what went wrong with it', async () => {
    const { result: outcome } = await run(pipeline({ steps: ['scrape'] }));
    expect(outcome['pages']).toEqual({
      scnsrc: [{ pageNumber: 1, attemptNumber: 1, status: 'success' }],
      ddlvalley: { error: 'blocked' },
    });
    expect(outcome['enrich']).toBeUndefined();
  });

  it('backfills the pages asked for, for just the source asked for', async () => {
    await run(
      pipeline({ source: 'scnsrc', backfill_pages: 3, steps: ['scrape'] }),
    );
    expect(calls).toEqual([
      'scrape:scnsrc:1',
      'scrape:scnsrc:2',
      'scrape:scnsrc:3',
    ]);
  });

  it('runs only the steps asked for', async () => {
    await run(pipeline({ steps: ['enrich'] }));
    expect(calls).toEqual(['enrich']);
    calls.length = 0;
    await run(pipeline({ steps: ['torrents'] }));
    expect(calls).toEqual(['torrents:tt1:3']);
  });

  it('asks only the torrent providers named', async () => {
    await run(pipeline({ steps: ['torrents'], torrent_providers: ['apibay'] }));
    expect(calls).toEqual(['torrents:tt1:1']);
  });
});
