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

/** The dependencies of the operations, and the calls the fakes recorded in order. */
export interface OperationFixture {
  readonly deps: OperationDeps;
  readonly calls: string[];
}

const result = z.record(z.string(), z.unknown());

/**
 * A fresh database holding one movie released three days ago, and fakes for
 * every other dependency that push their calls onto `calls`. Pass `overrides`
 * to replace any dependency.
 */
export async function operationFixture(
  overrides: Partial<OperationDeps> = {},
): Promise<OperationFixture> {
  const calls: string[] = [];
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
  const deps: OperationDeps = {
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
        calls.push('genres');
      },
    },
    tmdb: {
      enrichMovie: async (imdbId) => {
        calls.push(`movie:${imdbId}`);
        return 'found';
      },
      backfillFromRawCredits: async () => {
        calls.push('backfill');
        return 0;
      },
      recomputeTalentScores: async () => {
        calls.push('talent');
        return 4;
      },
    },
    people: {
      listPendingIds: async () => [7],
      enrichOne: async (personId) => {
        calls.push(`person:${personId}`);
        return true;
      },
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
          `torrents:${request.imdbIds.join(',')}:${request.providers.length}:${request.limit}`,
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
  return { deps: { ...deps, ...overrides }, calls };
}

/**
 * Run one operation through RunOperation and read back the row as logged, with
 * its result parsed as an object.
 */
export async function runOperation(
  deps: OperationDeps,
  request: OperationRequest,
) {
  const row = await new RunOperation(deps).run(request);
  return {
    status: row.status,
    result: result.parse(JSON.parse(row.result ?? '{}')),
  };
}
