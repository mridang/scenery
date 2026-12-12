/**
 * @packageDocumentation
 *
 * Key-derivation primitives for Web Push payload encryption (RFC 8291 and
 * RFC 5869). They live apart from {@link PayloadEncryptor} so the encryptor
 * reads as the protocol steps and the cryptographic building blocks are
 * testable on their own against published vectors.
 */

import { Base64Url } from './encode';

/** HKDF, HMAC and JWK helpers that {@link PayloadEncryptor} threads through RFC 8291. */
export class KeyDerivation {
  /**
   * Translate a P-256 JWK public key into the 65-byte uncompressed point form
   * (`0x04 || x || y`) that Web Push puts on the wire as the server key.
   *
   * @param jwk - A JWK exported from Web Crypto, with `x` and `y` set.
   * @returns The uncompressed SEC1 point.
   * @throws When the JWK has no `x` or `y` coordinate.
   */
  public static jwkToUncompressedPoint(jwk: JsonWebKey): Uint8Array {
    if (jwk.x === undefined || jwk.y === undefined) {
      throw new Error('JWK is missing x/y coordinates');
    }
    const b64u = new Base64Url();
    return b64u.concatBytes(
      new Uint8Array([0x04]),
      b64u.b64uDecode(jwk.x),
      b64u.b64uDecode(jwk.y),
    );
  }

  /**
   * HKDF (RFC 5869) with an extract step followed by a single expand block.
   * Web Crypto's native `HKDF` needs a `CryptoKey` and does not expose the
   * intermediate PRK that RFC 8291 threads between its two HKDF chains, so
   * this works directly on `crypto.subtle.sign`.
   *
   * @param salt - The HKDF salt, used as the HMAC key for the extract step.
   * @param ikm - The input keying material.
   * @param info - The context and application-specific info string.
   * @param length - Output length in bytes; at most 32.
   * @returns `length` bytes of derived key material.
   */
  public static async hkdf(
    salt: Uint8Array,
    ikm: Uint8Array,
    info: Uint8Array,
    length: number,
  ): Promise<Uint8Array> {
    const prk = await KeyDerivation.hmacSha256(salt, ikm);
    return KeyDerivation.hkdfExpand(prk, info, length);
  }

  /**
   * HMAC-SHA-256 of `data` under `key`, the building block of both HKDF steps.
   *
   * @param key - The HMAC key bytes.
   * @param data - The message to authenticate.
   * @returns The 32-byte MAC.
   */
  public static async hmacSha256(
    key: Uint8Array,
    data: Uint8Array,
  ): Promise<Uint8Array> {
    const b64u = new Base64Url();
    const cryptoKey = await crypto.subtle.importKey(
      'raw',
      b64u.bs(key),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign'],
    );
    return new Uint8Array(
      await crypto.subtle.sign('HMAC', cryptoKey, b64u.bs(data)),
    );
  }

  /**
   * HKDF-Expand for outputs of at most 32 bytes, so one HMAC block (T(1)) is
   * enough and the multi-block loop of RFC 5869 is not needed.
   *
   * @param prk - A pseudo-random key, as produced by the extract step.
   * @param info - The context and application-specific info string.
   * @param length - Output length in bytes; at most 32.
   * @returns The first `length` bytes of the expanded output.
   */
  public static async hkdfExpand(
    prk: Uint8Array,
    info: Uint8Array,
    length: number,
  ): Promise<Uint8Array> {
    const block = await KeyDerivation.hmacSha256(
      prk,
      new Base64Url().concatBytes(info, new Uint8Array([0x01])),
    );
    return block.slice(0, length);
  }
}
