import { describe, expect, it, jest } from '@jest/globals';

const attributes: Record<string, unknown> = {};

// eslint-disable-next-line tslop/no-module-mocking -- the code under test imports cloudflare:workers directly, so only mocking the module can stand in for it
jest.unstable_mockModule(
  'cloudflare:workers',
  () => ({
    WorkflowEntrypoint: class {
      env: unknown;
      constructor(_ctx: unknown, env: unknown) {
        this.env = env;
      }
    },
    tracing: {
      getActiveSpan: () => ({
        setAttribute: (key: string, value: unknown) => {
          attributes[key] = value;
        },
      }),
    },
  }),
  { virtual: true },
);

const { ScrapeWorkflow } = await import('@/workflows/scrape');

describe('ScrapeWorkflow error context', () => {
  it('names the job and the instance before any work', async () => {
    // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion -- the Workflow constructor takes the Worker's ExecutionContext and env, which this test never reads, so empty objects stand in
    const workflow = new ScrapeWorkflow({} as never, {} as never);
    const failing = {
      do: async () => {
        throw new Error('stop here');
      },
    };
    await Promise.resolve(
      workflow.run(
        {
          payload: {},
          timestamp: new Date(),
          instanceId: 'run-7',
          workflowName: 'scrape',
        },
        // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion -- the step is a stand-in with a single do that always throws; the workflow is only run until its first step
        failing as never,
      ),
    ).catch(() => undefined);
    expect(attributes).toEqual({
      'job.name': 'scrape',
      'workflow.instance_id': 'run-7',
    });
  });
});

describe('ScrapeWorkflow refresh', () => {
  it('refreshes each due film, pausing after every twenty', async () => {
    const due = Array.from({ length: 41 }, (_, index) => ({
      imdbId: `tt${index}`,
      tmdbId: index,
      releaseDate: null,
    }));
    const pauses: string[] = [];
    // Answers every step by name, so no callback reaches a service.
    const step = {
      do: async (name: string) => {
        if (name === 'list-due-refresh') {
          return due;
        }
        if (name === 'list-pending') {
          return [];
        }
        return name.startsWith('refresh:') ? true : {};
      },
      sleep: async (name: string) => {
        pauses.push(name);
      },
    };
    const sources = { TMDB_API_KEY: '', SCRAPINGANT_API_KEY: 'k', DB: {} };
    // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion -- only the bindings read before the first step are needed
    const workflow = new ScrapeWorkflow({} as never, sources as never);
    const result = await workflow.run(
      {
        payload: {},
        timestamp: new Date(),
        instanceId: 'run-8',
        workflowName: 'scrape',
      },
      // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion -- a stand-in with the two step methods the workflow calls
      step as never,
    );
    expect([result.refreshed, pauses]).toEqual([
      41,
      ['refresh-pause:20', 'refresh-pause:40'],
    ]);
  });
});
