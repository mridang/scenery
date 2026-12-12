/**
 * @packageDocumentation
 *
 * Tests for the page requester.
 */

import { describe, expect, it } from '@jest/globals';

import { PageRequester } from '@/domain/adapters/sources/request-page';

describe('requestPage', () => {
  it('returns ok with the body and headers on a 200', async () => {
    const transport: typeof fetch = async () =>
      new Response('<html>ok</html>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      });

    const result = await new PageRequester().requestPage(
      transport,
      'https://example.test/',
    );

    expect(result.ok).toBe(true);
    expect(result.httpStatus).toBe(200);
    expect(result.html).toBe('<html>ok</html>');
    expect(result.byteSize).toBe('<html>ok</html>'.length);
    expect(result.responseHeaders?.['content-type']).toBe('text/html');
    expect(result.error).toBeUndefined();
  });

  it('returns not-ok with the status and partial body on a non-2xx', async () => {
    const transport: typeof fetch = async () =>
      new Response('blocked', { status: 403 });

    const result = await new PageRequester().requestPage(
      transport,
      'https://example.test/',
    );

    expect(result.ok).toBe(false);
    expect(result.httpStatus).toBe(403);
    expect(result.error).toContain('403');
    expect(result.html).toBe('blocked');
    expect(result.byteSize).toBe('blocked'.length);
  });

  it('returns not-ok with the error message when the transport throws', async () => {
    const transport: typeof fetch = async () => {
      throw new Error('network down');
    };

    const result = await new PageRequester().requestPage(
      transport,
      'https://example.test/',
    );

    expect(result.ok).toBe(false);
    expect(result.error).toBe('network down');
    expect(result.byteSize).toBe(0);
    expect(result.html).toBeUndefined();
  });

  it('stringifies non-Error throws', async () => {
    const transport: typeof fetch = async () => {
      // eslint-disable-next-line @typescript-eslint/only-throw-error -- the test checks that a thrown non-Error value is stringified
      throw 'boom';
    };

    const result = await new PageRequester().requestPage(
      transport,
      'https://example.test/',
    );

    expect(result.ok).toBe(false);
    expect(result.error).toBe('boom');
    expect(result.byteSize).toBe(0);
  });
});
