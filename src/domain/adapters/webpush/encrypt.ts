/**
 * @packageDocumentation
 *
 * Web Push payload encryption (RFC 8291, `aes128gcm` content-encoding).
 * The recipient subscription gives us a P-256 public key (`p256dh`) and
 * a 16-byte auth secret. We:
 *
 *   1. Generate a fresh server P-256 keypair for this single message.
 *   2. ECDH(server-private, sub-public) → 32-byte shared secret.
 *   3. HKDF-Extract(sub-auth, ECDH) → PRK_key.
 *   4. HKDF-Expand a 16-byte content-encryption key + 12-byte nonce.
 *   5. AES-128-GCM(plaintext + 0x02 padding marker).
 *   6. Prepend the RFC 8188 header (salt, rs, idlen, keyid=server pubkey).
 *
 * Output is a single binary blob ready to POST as the body with
 * `Content-Encoding: aes128gcm`.
 */

import { Base64Url } from './encode';

/** What {@link PayloadEncryptor.encryptPayload} produces: the bytes to POST and the salt and key that went into them. */
export interface EncryptedPayload {
  /** Full RFC 8188 body — header || ciphertext. */
  readonly body: Uint8Array;
  /** Server's ephemeral public key (uncompressed point). */
  readonly serverPublicKey: Uint8Array;
  /** 16-byte random salt embedded in the body header. */
  readonly salt: Uint8Array;
}

/** Encrypts a notification so only the subscribed browser can read it (RFC 8291). */
export class PayloadEncryptor {
  /**
   * Encrypt `plaintext` for a single Web Push recipient, in the shape browsers
   * expect when the body is sent with `Content-Encoding: aes128gcm`.
   *
   * @param opts - The plaintext, the recipient's keys, and optional salt and
   * server key overrides that make the output deterministic in tests.
   * @returns The body to POST plus the salt and server public key inside it.
   * @throws When the recipient key is not a valid P-256 point.
   */
  public async encryptPayload(opts: {
    readonly plaintext: Uint8Array;
    readonly subscriberPublicKeyB64u: string;
    readonly subscriberAuthB64u: string;
    /** Override the random salt for deterministic tests. */
    readonly saltOverride?: Uint8Array;
    /** Override the server ephemeral keypair for deterministic tests. */
    readonly serverKeyPairOverride?: CryptoKeyPair;
  }): Promise<EncryptedPayload> {
    const subPubBytes = new Base64Url().b64uDecode(
      opts.subscriberPublicKeyB64u,
    );
    const subAuth = new Base64Url().b64uDecode(opts.subscriberAuthB64u);

    const serverKeyPair =
      opts.serverKeyPairOverride ??
      (await crypto.subtle.generateKey(
        { name: 'ECDH', namedCurve: 'P-256' },
        true,
        ['deriveBits'],
      ));

    const serverPubJwk = await crypto.subtle.exportKey(
      'jwk',
      serverKeyPair.publicKey,
    );
    const serverPub = jwkToUncompressedPoint(serverPubJwk);

    const subPubKey = await crypto.subtle.importKey(
      'raw',
      new Base64Url().bs(subPubBytes),
      { name: 'ECDH', namedCurve: 'P-256' },
      false,
      [],
    );
    const sharedSecret = new Uint8Array(
      await crypto.subtle.deriveBits(
        { name: 'ECDH', public: subPubKey },
        serverKeyPair.privateKey,
        256,
      ),
    );
    const authInfo = new Base64Url().concatBytes(
      new TextEncoder().encode('WebPush: info'),
      new Uint8Array([0x00]),
      subPubBytes,
      serverPub,
    );
    const prkKey = await hkdf(subAuth, sharedSecret, authInfo, 32);

    const salt =
      opts.saltOverride ?? crypto.getRandomValues(new Uint8Array(16));
    const cek = await hkdf(
      salt,
      prkKey,
      new Base64Url().concatBytes(
        new TextEncoder().encode('Content-Encoding: aes128gcm'),
        new Uint8Array([0x00]),
      ),
      16,
    );
    const nonce = await hkdf(
      salt,
      prkKey,
      new Base64Url().concatBytes(
        new TextEncoder().encode('Content-Encoding: nonce'),
        new Uint8Array([0x00]),
      ),
      12,
    );
    const padded = new Base64Url().concatBytes(
      opts.plaintext,
      new Uint8Array([0x02]),
    );
    const cekKey = await crypto.subtle.importKey(
      'raw',
      new Base64Url().bs(cek),
      { name: 'AES-GCM' },
      false,
      ['encrypt'],
    );
    const ciphertext = new Uint8Array(
      await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv: new Base64Url().bs(nonce) },
        cekKey,
        new Base64Url().bs(padded),
      ),
    );
    const rs = new Uint8Array(4);
    new DataView(rs.buffer).setUint32(0, 4096, false);
    const header = new Base64Url().concatBytes(
      salt,
      rs,
      new Uint8Array([serverPub.length]),
      serverPub,
    );

    return {
      body: new Base64Url().concatBytes(header, ciphertext),
      serverPublicKey: serverPub,
      salt,
    };
  }
}

/** Translate a P-256 JWK public key into the 65-byte uncompressed point form. */
function jwkToUncompressedPoint(jwk: JsonWebKey): Uint8Array {
  if (jwk.x === undefined || jwk.y === undefined) {
    throw new Error('JWK is missing x/y coordinates');
  }
  return new Base64Url().concatBytes(
    new Uint8Array([0x04]),
    new Base64Url().b64uDecode(jwk.x),
    new Base64Url().b64uDecode(jwk.y),
  );
}

/**
 * HKDF (RFC 5869) helper: single Expand step on top of an HMAC-SHA-256
 * Extract. Web Crypto's native `HKDF` requires a CryptoKey and doesn't
 * expose the intermediate PRK we need to thread between RFC 8291's two
 * HKDF chains, so we implement it directly on top of `crypto.subtle.sign`.
 */
async function hkdf(
  salt: Uint8Array,
  ikm: Uint8Array,
  info: Uint8Array,
  length: number,
): Promise<Uint8Array> {
  const prk = await hmacSha256(salt, ikm);
  return hkdfExpand(prk, info, length);
}

/** HMAC-SHA-256 of `data` under `key`: the building block of both HKDF steps. */
async function hmacSha256(
  key: Uint8Array,
  data: Uint8Array,
): Promise<Uint8Array> {
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    new Base64Url().bs(key),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return new Uint8Array(
    await crypto.subtle.sign('HMAC', cryptoKey, new Base64Url().bs(data)),
  );
}

/** HKDF-Expand for outputs of at most 32 bytes, so a single HMAC block (T(1)) is enough. */
async function hkdfExpand(
  prk: Uint8Array,
  info: Uint8Array,
  length: number,
): Promise<Uint8Array> {
  const block = await hmacSha256(
    prk,
    new Base64Url().concatBytes(info, new Uint8Array([0x01])),
  );
  return block.slice(0, length);
}
