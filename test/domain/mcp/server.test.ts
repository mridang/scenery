import { createMcpHandler } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { describe, expect, it } from '@jest/globals';

import { McpServerFactory } from '@/domain/mcp/server';

/**
 * Runs `run` with the schema compiler of the Ajv checker refused, as Cloudflare
 * Workers refuse code generated from strings. Only Ajv's generated code is
 * refused: other code that builds functions (such as Zod's fast path) still runs.
 */
async function withoutSchemaCompilation<T>(run: () => Promise<T>): Promise<T> {
  const original = globalThis.Function;
  const guarded = new Proxy(original, {
    construct(target, args: unknown[]) {
      const sources = args.map(String);
      if (sources.some((source) => source.includes('scope.schema'))) {
        throw new EvalError(
          'Code generation from strings disallowed for this context',
        );
      }
      return new target(...sources);
    },
  });
  Reflect.set(globalThis, 'Function', guarded);
  try {
    return await run();
  } finally {
    Reflect.set(globalThis, 'Function', original);
  }
}

describe('McpServerFactory', () => {
  it('lists its tools without generating code at runtime', async () => {
    const factory = new McpServerFactory(async () => {
      throw new Error('not called by tools/list');
    });
    const handler = createMcpHandler(() => factory.create());
    const request = new Request('https://scenery.apps.mrida.ng/mcp', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/list',
        params: {},
      }),
    });

    const response = await withoutSchemaCompilation(async () =>
      handler.fetch(request),
    );

    expect(response.status).toBe(200);
  });
});

describe('the handshake', () => {
  it('names the server with a title, a description, a website and icons', async () => {
    const handler = createMcpHandler(() =>
      new McpServerFactory(async () => {
        throw new Error('not called by initialize');
      }).create(),
    );
    const response = await handler.fetch(
      new Request('https://scenery.apps.mrida.ng/mcp', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json, text/event-stream',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'initialize',
          params: {
            protocolVersion: '2025-06-18',
            capabilities: {},
            clientInfo: { name: 'test', version: '1.0.0' },
          },
        }),
      }),
    );
    const text = await response.text();
    const data = text
      .split('\n')
      .find((line) => line.startsWith('data: '))
      ?.slice('data: '.length);
    const reply = z
      .looseObject({
        result: z.looseObject({
          serverInfo: z.record(z.string(), z.unknown()),
        }),
      })
      .parse(JSON.parse(data ?? text));
    expect(reply.result.serverInfo).toMatchObject({
      name: 'scenery',
      title: 'Scenery',
      websiteUrl: 'https://scenery.apps.mrida.ng',
      icons: expect.arrayContaining([
        expect.objectContaining({
          src: 'https://scenery.apps.mrida.ng/icons/icon-192.png',
        }),
      ]),
    });
    expect(reply.result.serverInfo['description']).toEqual(expect.any(String));
  });
});
