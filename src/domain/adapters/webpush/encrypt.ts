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
 * `Content-Encoding: aes128gcm`. The HKDF and JWK primitives live in
 * {@link KeyDerivation}.
 */

import { Base64Url } from './encode';
import { KeyDerivation } from './key-derivation';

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
    const serverPub = KeyDerivation.jwkToUncompressedPoint(serverPubJwk);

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
    const prkKey = await KeyDerivation.hkdf(
      subAuth,
      sharedSecret,
      authInfo,
      32,
    );

    const salt =
      opts.saltOverride ?? crypto.getRandomValues(new Uint8Array(16));
    const cek = await KeyDerivation.hkdf(
      salt,
      prkKey,
      new Base64Url().concatBytes(
        new TextEncoder().encode('Content-Encoding: aes128gcm'),
        new Uint8Array([0x00]),
      ),
      16,
    );
    const nonce = await KeyDerivation.hkdf(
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
