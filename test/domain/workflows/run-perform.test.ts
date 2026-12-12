import { describe, expect, it } from '@jest/globals';

import { RunPerform } from '@/domain/workflows/run-perform';
import { operationFixture } from './run-operation-fixture';

describe('RunPerform', () => {
  it('sweeps OMDB for the limit asked and reports it in snake_case', async () => {
    const { deps } = await operationFixture();
    expect(
      await new RunPerform(deps).run({
        type: 'omdb_backfill',
        parameters: { limit: 9 },
      }),
    ).toEqual({ limit: 9, scanned: 9, found: 1, not_found: 2, errored: 3 });
  });

  it('starts the notify workflow for a push trigger and returns its instance', async () => {
    const { deps } = await operationFixture();
    expect(
      await new RunPerform(deps).run({ type: 'push_trigger', parameters: {} }),
    ).toEqual({ instance_id: 'inst-1', status: 'queued' });
  });

  it('runs a pipeline run and returns its result', async () => {
    const { deps } = await operationFixture();
    expect(
      await new RunPerform(deps).run({
        type: 'pipeline_run',
        parameters: { backfill_pages: 0, steps: ['torrents'] },
      }),
    ).toMatchObject({
      sources: ['scnsrc', 'ddlvalley'],
      torrents: { scanned: 1 },
    });
  });
});
