/**
 * @packageDocumentation
 *
 * Tests for `ranker`.
 */

import { describe, expect, it, jest } from '@jest/globals';

// eslint-disable-next-line tslop/no-module-mocking -- the code under test imports cloudflare:workers directly, so only mocking the module can stand in for it
jest.unstable_mockModule(
  'cloudflare:workers',
  () => ({
    DurableObject: class {
      constructor(
        readonly ctx: unknown,
        readonly env: unknown,
      ) {}
    },
    WorkerEntrypoint: class {
      constructor(
        readonly ctx: unknown,
        readonly env: unknown,
      ) {}
    },
  }),
  { virtual: true },
);

const { JobIo, Ranker } = await import('@/workflows/ranker');

const input = {
  scorer: 'lambdamart' as const,
  rows: [],
  labels: [],
  candidates: [],
};

/** A Ranker over a container that runs `job` when monitored. */
const setUp = (job: (ranker: InstanceType<typeof Ranker>) => Promise<void>) => {
  const started: unknown[] = [];
  const container = {
    running: true,
    destroy: async () => {
      container.running = false;
    },
    interceptOutboundHttp: async () => undefined,
    start: (options: unknown) => started.push(options),
    monitor: async (): Promise<void> => job(ranker),
  };
  const ctx = {
    container,
    id: { toString: () => 'abc' },
    exports: { JobIo: () => ({}) },
  };
  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion -- only what the class reads is stood in for
  const ranker = new Ranker(ctx as never, {} as never);
  return { ranker, started };
};

describe('Ranker', () => {
  it('returns what the job saved, with no internet for the container', async () => {
    const { ranker, started } = setUp(async (running) => {
      expect(await running.input()).toEqual(input);
      await running.save([1, 2]);
    });

    expect(await ranker.run(input)).toEqual([1, 2]);
    expect(started).toEqual([{ enableInternet: false }]);
    expect(await ranker.input()).toBeNull();
  });

  it('fails when the job sends nothing', async () => {
    const { ranker } = setUp(async () => undefined);

    await expect(ranker.run(input)).rejects.toThrow('sent no scores');
  });

  it('passes on the failure of the container', async () => {
    const { ranker } = setUp(async () => {
      throw new Error('no instance');
    });

    await expect(ranker.run(input)).rejects.toThrow('no instance');
  });
});

describe('JobIo', () => {
  const saved: unknown[] = [];
  /* eslint-disable @typescript-eslint/no-unsafe-type-assertion -- only what the class reads is stood in for */
  const io = new JobIo(
    { props: { id: 'abc' } } as never,
    {
      RANKER: {
        idFromString: (id: string) => id,
        get: () => ({
          input: async () => input,
          save: async (scores: unknown) => {
            saved.push(scores);
          },
        }),
      },
    } as never,
  );
  /* eslint-enable @typescript-eslint/no-unsafe-type-assertion -- the stand-ins end here */

  it('gives the input', async () => {
    const response = await io.fetch(new Request('http://job.internal/input'));

    expect(await response.json()).toEqual(input);
  });

  it('takes the scores', async () => {
    const response = await io.fetch(
      new Request('http://job.internal/output', {
        method: 'POST',
        body: '{"scores":[3]}',
      }),
    );

    expect([response.status, saved]).toEqual([204, [[3]]]);
  });

  it('knows nothing else', async () => {
    const response = await io.fetch(new Request('http://job.internal/secrets'));

    expect(response.status).toBe(404);
  });
});
