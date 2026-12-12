import { describe, expect, it } from '@jest/globals';

import { RunScrape } from '@/domain/workflows/run-scrape';
import { operationFixture } from './run-operation-fixture';
import type { PipelineRunParameters } from '@/domain/workflows';

const parameters: PipelineRunParameters = {
  backfill_pages: 0,
  steps: ['scrape'],
};

describe('RunScrape', () => {
  it('scrapes page 1 of a source when the run does not backfill', async () => {
    const { deps, calls } = await operationFixture();
    await new RunScrape(deps).run(parameters, ['scnsrc']);
    expect(calls).toEqual(['scrape:scnsrc:1']);
  });

  it('backfills the pages asked for, for each source in turn', async () => {
    const { deps, calls } = await operationFixture();
    await new RunScrape(deps).run({ ...parameters, backfill_pages: 3 }, [
      'scnsrc',
    ]);
    expect(calls).toEqual([
      'scrape:scnsrc:1',
      'scrape:scnsrc:2',
      'scrape:scnsrc:3',
    ]);
  });

  it('keeps going when one source fails, and says what went wrong with it', async () => {
    const { deps } = await operationFixture();
    expect(
      await new RunScrape(deps).run(parameters, ['ddlvalley', 'scnsrc']),
    ).toEqual({
      ddlvalley: { error: 'blocked' },
      scnsrc: [{ pageNumber: 1, attemptNumber: 1, status: 'success' }],
    });
  });
});
