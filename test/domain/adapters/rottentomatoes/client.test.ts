import { describe, expect, it } from '@jest/globals';

import { RottenTomatoesClient } from '@/domain/adapters/rottentomatoes/client';

describe('RottenTomatoesClient.search', () => {
  it('searches the film index by title with the public identifiers', async () => {
    const calls: URL[] = [];
    const client = new RottenTomatoesClient(
      { appId: 'APP', searchKey: 'key' },
      async (input) => {
        calls.push(new URL(input instanceof Request ? input.url : input));
        return new Response('{"hits":[]}');
      },
    );

    await client.search('Heat & Dust');

    expect([
      calls[0]?.origin,
      calls[0]?.pathname,
      calls[0]?.searchParams.get('query'),
      calls[0]?.searchParams.get('x-algolia-api-key'),
    ]).toEqual([
      'https://app-dsn.algolia.net',
      '/1/indexes/content_rt',
      'Heat & Dust',
      'key',
    ]);
  });
});
