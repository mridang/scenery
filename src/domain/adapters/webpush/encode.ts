/**
 * @packageDocumentation
 *
 * Base64url and byte-buffer helpers for the Web Push adapter. Web Push writes
 * every key and salt as base64url (URL-safe, no padding); the platform
 * `btoa`/`atob` speak standard base64 with `+`, `/` and `=`, so this translates.
 */

const PAD = '=';

/** Byte and base64url conversions the Web Crypto calls of the adapter need. */
export class Base64Url {
  /**
   * Decode base64 or base64url to bytes; missing padding is restored.
   *
   * @param input - The encoded text.
   */
  public b64uDecode(input: string): Uint8Array {
    const std = input.replaceAll('-', '+').replaceAll('_', '/');
    const padded = std + PAD.repeat((4 - (std.length % 4)) % 4);
    const bin = atob(padded);
    return Uint8Array.from(bin, (char) => char.codePointAt(0) ?? 0);
  }

  /**
   * Encode bytes as base64url without `=` padding, the form Web Push and JWTs use.
   *
   * @param bytes - The bytes to encode.
   */
  public b64uEncode(bytes: Uint8Array): string {
    const s = Array.from(bytes, (byte) => String.fromCodePoint(byte)).join('');
    const [unpadded = ''] = btoa(s)
      .replaceAll('+', '-')
      .replaceAll('/', '_')
      .split('=');
    return unpadded;
  }

  /**
   * Join byte arrays end to end.
   *
   * @param parts - The arrays, in output order.
   */
  public concatBytes(...parts: readonly Uint8Array[]): Uint8Array {
    return Uint8Array.from(parts.flatMap((part) => [...part]));
  }

  /**
   * A `Uint8Array` as a {@link BufferSource} for Web Crypto. The lib models the
   * underlying buffer's variance (it may be a `SharedArrayBuffer`), so a typed
   * array of unknown buffer is not a BufferSource to the compiler; a copy over a
   * plain `ArrayBuffer` is.
   *
   * @param input - The bytes to wrap.
   */
  public bs(input: Uint8Array): BufferSource {
    return new Uint8Array(input);
  }
}
