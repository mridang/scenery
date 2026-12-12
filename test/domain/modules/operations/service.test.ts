/**
 * @packageDocumentation
 *
 * Tests for the operations service.
 */

import { beforeEach, describe, expect, it } from '@jest/globals';

import { databaseFrom } from '@/domain/db/client';
import {
  OperationRepository,
  OperationsService,
} from '@/domain/modules/operations';
import { APP_MIGRATIONS } from '../../../helpers/db/migrations';
import { sqliteD1 } from '../../../helpers/db/sqlite-d1';

let operations: OperationsService;

beforeEach(() => {
  const built = sqliteD1(...APP_MIGRATIONS);
  operations = new OperationsService(
    new OperationRepository(databaseFrom(built.d1)),
  );
});

describe('OperationsService', () => {
  it('logs an operation as running, then as finished with its result', async () => {
    await operations.start({
      id: 'op-1',
      type: 'omdb_backfill',
      parameters: { limit: 5 },
      createdAt: '2026-06-01T00:00:00Z',
    });
    expect(await operations.get('op-1')).toMatchObject({
      status: 'running',
      parameters: '{"limit":5}',
    });

    await operations.finish(
      'op-1',
      'succeeded',
      { scanned: 5 },
      '2026-06-01T00:00:09Z',
    );

    expect(await operations.get('op-1')).toMatchObject({
      status: 'succeeded',
      result: '{"scanned":5}',
      finished_at: '2026-06-01T00:00:09Z',
    });
  });

  it('has nothing for an id it never logged', async () => {
    expect(await operations.get('missing')).toBeUndefined();
  });
});
