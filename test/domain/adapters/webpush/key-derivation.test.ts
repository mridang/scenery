/**
 * @packageDocumentation
 *
 * Tests for the HKDF, HMAC and JWK primitives of the Web Push adapter, checked
 * against the published RFC 5869 and RFC 4231 test vectors.
 */

import { describe, expect, it } from '@jest/globals';

import { KeyDerivation } from '@/domain/adapters/webpush/key-derivation';

const toHex = (bytes: Uint8Array): string =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');

const fromHex = (hex: string): Uint8Array =>
  Uint8Array.from(hex.match(/../gu) ?? [], (pair) => Number.parseInt(pair, 16));

/** Base64url without padding, the encoding JWK coordinates use. */
const toBase64Url = (bytes: Uint8Array): string =>
  Buffer.from(bytes).toString('base64url');

describe('KeyDerivation', () => {
  it('matches the RFC 5869 test case 1 output', async () => {
    const okm = await KeyDerivation.hkdf(
      fromHex('000102030405060708090a0b0c'),
      new Uint8Array(22).fill(0x0b),
      fromHex('f0f1f2f3f4f5f6f7f8f9'),
      32,
    );

    expect(toHex(okm)).toBe(
      '3cb25f25faacd57a90434f64d0362f2a2d2d0a90cf1a5a4c5db02d56ecc4c5bf',
    );
  });

  it('matches the RFC 4231 test case 1 HMAC-SHA-256', async () => {
    const mac = await KeyDerivation.hmacSha256(
      new Uint8Array(20).fill(0x0b),
      new TextEncoder().encode('Hi There'),
    );

    expect(toHex(mac)).toBe(
      'b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7',
    );
  });

  it('encodes a P-256 JWK as the 65-byte uncompressed point', () => {
    const x = new Uint8Array(32).fill(0x01);
    const y = new Uint8Array(32).fill(0x02);
    const point = KeyDerivation.jwkToUncompressedPoint({
      kty: 'EC',
      crv: 'P-256',
      x: toBase64Url(x),
      y: toBase64Url(y),
    });

    expect(point).toHaveLength(65);
    expect(point[0]).toBe(0x04);
    expect([...point.subarray(1, 33)]).toEqual([...x]);
    expect([...point.subarray(33)]).toEqual([...y]);
  });

  it('refuses a JWK that has no y coordinate', () => {
    expect(() =>
      KeyDerivation.jwkToUncompressedPoint({ kty: 'EC', x: 'AQ' }),
    ).toThrow('JWK is missing x/y coordinates');
  });
});
