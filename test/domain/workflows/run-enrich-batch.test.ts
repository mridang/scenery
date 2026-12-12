import { describe, expect, it } from '@jest/globals';

import { RunEnrichBatch } from '@/domain/workflows/run-enrich-batch';
import { operationFixture } from './run-operation-fixture';

describe('RunEnrichBatch', () => {
  it('enriches the pending movie and person in order, after the genres and before the talent scores', async () => {
    const { deps, calls } = await operationFixture();
    await new RunEnrichBatch(deps).run();
    expect(calls).toEqual([
      'genres',
      'movie:tt1',
      'backfill',
      'person:7',
      'talent',
    ]);
  });

  it('reports how many movies and people it offered, and the talent scores it recomputed', async () => {
    const { deps } = await operationFixture();
    expect(await new RunEnrichBatch(deps).run()).toEqual({
      movies: 1,
      people: 1,
      talent_scored: 4,
    });
  });

  it('stops at a failing movie, so nothing after it is enriched', async () => {
    const { deps, calls } = await operationFixture();
    const batch = new RunEnrichBatch({
      ...deps,
      tmdb: {
        ...deps.tmdb,
        enrichMovie: async () => {
          throw new Error('tmdb down');
        },
      },
    });
    await expect(batch.run()).rejects.toThrow('tmdb down');
    expect(calls).toEqual(['genres']);
  });
});
