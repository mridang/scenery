/**
 * @packageDocumentation
 *
 * Tests for the base64url and byte helpers of the Web Push adapter.
 */

import { describe, expect, it } from '@jest/globals';

import { Base64Url } from '@/domain/adapters/webpush/encode';

describe('Base64Url', () => {
  it('encodes without padding and decodes back', () => {
    const bytes = new Uint8Array([251, 255, 254, 1]);
    const encoded = new Base64Url().b64uEncode(bytes);

    expect(encoded).toBe('-__-AQ');
    expect([...new Base64Url().b64uDecode(encoded)]).toEqual([...bytes]);
  });

  it('joins byte arrays in order', () => {
    const joined = new Base64Url().concatBytes(
      new Uint8Array([1]),
      new Uint8Array([2, 3]),
    );

    expect([...joined]).toEqual([1, 2, 3]);
  });
});
