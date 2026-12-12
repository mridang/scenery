import { describe, expect, it } from '@jest/globals';

import { RunPipeline } from '@/domain/workflows/run-pipeline';
import { operationFixture } from './run-operation-fixture';
import type { PipelineRunParameters } from '@/domain/workflows';

const pipeline = (
  parameters: Partial<PipelineRunParameters>,
): PipelineRunParameters => ({
  backfill_pages: 0,
  steps: ['scrape', 'enrich', 'torrents'],
  ...parameters,
});

describe('RunPipeline', () => {
  it('runs every step by default, on page 1 of every source, in order', async () => {
    const { deps, calls } = await operationFixture();
    const outcome = await new RunPipeline(deps).run(pipeline({}));
    expect(calls).toEqual([
      'scrape:scnsrc:1',
      'scrape:ddlvalley:1',
      'genres',
      'movie:tt1',
      'backfill',
      'person:7',
      'talent',
      'torrents:tt1:3:200',
    ]);
    expect(outcome).toMatchObject({
      sources: ['scnsrc', 'ddlvalley'],
      enrich: { movies: 1, people: 1, talent_scored: 4 },
      torrents: { scanned: 1 },
    });
    expect(typeof outcome['started_at']).toBe('string');
    expect(typeof outcome['finished_at']).toBe('string');
  });

  it('runs only the steps asked for', async () => {
    const { deps, calls } = await operationFixture();
    await new RunPipeline(deps).run(pipeline({ steps: ['torrents'] }));
    expect(calls).toEqual(['torrents:tt1:3:200']);
  });

  it('leaves out the result of every step not asked for', async () => {
    const { deps } = await operationFixture();
    const outcome = await new RunPipeline(deps).run(
      pipeline({ steps: ['enrich'] }),
    );
    expect(outcome).toMatchObject({ pages: {}, enrich: { movies: 1 } });
    expect(outcome['torrents']).toBeUndefined();
  });

  it('scrapes just the source asked for', async () => {
    const { deps, calls } = await operationFixture();
    const outcome = await new RunPipeline(deps).run(
      pipeline({ source: 'scnsrc', steps: ['scrape'] }),
    );
    expect(calls).toEqual(['scrape:scnsrc:1']);
    expect(outcome['sources']).toEqual(['scnsrc']);
  });

  it('asks only the torrent providers named', async () => {
    const { deps, calls } = await operationFixture();
    await new RunPipeline(deps).run(
      pipeline({ steps: ['torrents'], torrent_providers: ['apibay'] }),
    );
    expect(calls).toEqual(['torrents:tt1:1:200']);
  });
});
