import { describe, expect, it } from '@jest/globals';

import { operationFixture, runOperation } from './run-operation-fixture';

describe('RunOperation', () => {
  it('logs an operation as succeeded with the result it returned', async () => {
    const { deps } = await operationFixture();
    expect(
      await runOperation(deps, { type: 'push_trigger', parameters: {} }),
    ).toEqual({
      status: 'succeeded',
      result: { instance_id: 'inst-1', status: 'queued' },
    });
  });

  it('logs a failed operation with its error', async () => {
    const { deps } = await operationFixture({
      notify: {
        start: async () => {
          throw new Error('no workflow');
        },
      },
    });
    expect(
      await runOperation(deps, { type: 'push_trigger', parameters: {} }),
    ).toEqual({
      status: 'failed',
      result: { error: 'no workflow' },
    });
  });
});
