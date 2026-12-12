import { describe, expect, it } from '@jest/globals';

import { RunFindTorrents } from '@/domain/workflows/run-find-torrents';
import { operationFixture } from './run-operation-fixture';
import type { PipelineRunParameters } from '@/domain/workflows';

const parameters: PipelineRunParameters = {
  backfill_pages: 0,
  steps: ['torrents'],
};

describe('RunFindTorrents', () => {
  it('looks up the films due a lookup, with the default providers and the limit', async () => {
    const { deps, calls } = await operationFixture();
    await new RunFindTorrents(deps).run(parameters, 200);
    expect(calls).toEqual(['torrents:tt1:3:200']);
  });

  it('asks only the torrent providers named by the operator', async () => {
    const { deps, calls } = await operationFixture();
    await new RunFindTorrents(deps).run(
      { ...parameters, torrent_providers: ['apibay'] },
      200,
    );
    expect(calls).toEqual(['torrents:tt1:1:200']);
  });
});
