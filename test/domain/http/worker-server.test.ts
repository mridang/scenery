import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';

import { WorkerServer } from '@/domain/http/worker-server';
import { double } from '../../helpers/double';

/** A cache that keeps responses in memory, standing in for the Workers one. */
function memoryCache(): Cache {
  const stored = new Map<string, Response>();
  return double<Cache>({
    match: async (request: RequestInfo | URL) =>
      stored.get(new Request(request).url)?.clone(),
    put: async (request: RequestInfo | URL, response: Response) => {
      stored.set(new Request(request).url, response);
    },
  });
}

describe('the Worker in front of the app', () => {
  const before = Object.getOwnPropertyDescriptor(globalThis, 'caches');

  beforeAll(() => {
    Object.defineProperty(globalThis, 'caches', {
      configurable: true,
      value: { default: memoryCache() },
    });
  });

  afterAll(() => {
    if (before) {
      Object.defineProperty(globalThis, 'caches', before);
    } else {
      Reflect.deleteProperty(globalThis, 'caches');
    }
  });

  it('answers the second visit to the front page from the edge cache', async () => {
    const server = new WorkerServer({
      app: {
        fetch: async () =>
          new Response('<p>page</p>', {
            headers: { 'content-type': 'text/html' },
          }),
      },
    });
    const pending: Promise<unknown>[] = [];
    const ctx = double<ExecutionContext>({
      waitUntil: (work: Promise<unknown>) => {
        pending.push(work);
      },
    });
    const visit = async () =>
      server.handle(new Request('https://app.test/'), {}, ctx);

    await visit();
    await Promise.all(pending);
    const second = await visit();

    expect(second.headers.get('server-timing')).toContain('edge;desc="hit"');
  });
});
