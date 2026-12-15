/**
 * @packageDocumentation
 *
 * Who the owner is. There are no accounts: the owner proves it once with
 * `CRON_SECRET` and the browser then holds a cookie made from it, never the
 * secret itself. Unlike the operator endpoints, this is closed where no secret
 * is set, because it changes what the public site shows.
 */

import { OWNER_COOKIE } from '@/domain/http/site';

/** How long a sign-in lasts: a year, in seconds. */
const MAX_AGE_SECONDS = 31_536_000;

/** What the cookie value is the signature of. */
const SUBJECT = 'scenery-owner';

/** A hex SHA-256 signature. */
const SIGNATURE = /^[\da-f]{64}$/u;

/** Checks and issues the owner's credentials. */
export class OwnerSession {
  /**
   * @param secret - `CRON_SECRET`, if the deployment has one.
   */
  public constructor(private readonly secret: string | undefined) {}

  /** Whether `secret` is the deployment's. */
  public async isSecret(secret: string): Promise<boolean> {
    return secret !== '' && this.isOwner(await this.sign(secret));
  }

  /**
   * Whether a cookie value was issued by {@link cookie}. The platform compares
   * the signatures, in time that does not depend on where they differ.
   */
  public async isOwner(value: string | undefined): Promise<boolean> {
    if (!this.secret || !value || !SIGNATURE.test(value)) {
      return false;
    }
    const signature = Uint8Array.from(
      { length: value.length / 2 },
      (_, index) => Number.parseInt(value.slice(index * 2, index * 2 + 2), 16),
    );
    return crypto.subtle.verify(
      'HMAC',
      await this.key(this.secret),
      signature,
      new TextEncoder().encode(SUBJECT),
    );
  }

  /** Whether the request carries the owner's cookie or the secret as a bearer token. */
  public async allows(request: Request): Promise<boolean> {
    const authorization = request.headers.get('authorization');
    if (authorization?.startsWith('Bearer ')) {
      return this.isSecret(authorization.slice('Bearer '.length));
    }
    const cookie = request.headers
      .get('cookie')
      ?.split('; ')
      .find((each) => each.startsWith(`${OWNER_COOKIE}=`));
    return this.isOwner(cookie?.slice(OWNER_COOKIE.length + 1));
  }

  /** The `Set-Cookie` value that signs this browser in. */
  public async cookie(): Promise<string> {
    if (!this.secret) {
      throw new Error('There is no secret to sign in with');
    }
    return `${OWNER_COOKIE}=${await this.sign(this.secret)}; Path=/; Max-Age=${MAX_AGE_SECONDS}; HttpOnly; Secure; SameSite=Strict`;
  }

  /** The hex HMAC-SHA256 of the subject under `secret`. */
  private async sign(secret: string): Promise<string> {
    const signature = await crypto.subtle.sign(
      'HMAC',
      await this.key(secret),
      new TextEncoder().encode(SUBJECT),
    );
    return Array.from(new Uint8Array(signature), (byte) =>
      byte.toString(16).padStart(2, '0'),
    ).join('');
  }

  /** `secret` as an HMAC key. */
  private async key(secret: string): Promise<CryptoKey> {
    return crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign', 'verify'],
    );
  }
}
