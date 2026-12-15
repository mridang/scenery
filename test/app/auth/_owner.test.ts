/**
 * @packageDocumentation
 *
 * Tests for `_owner`.
 */

import { describe, expect, it } from '@jest/globals';

import { OwnerSession } from '@/app/auth/_owner';

const session = new OwnerSession('s3cret');

/** The value part of the cookie the session issues. */
const issued = async (): Promise<string> => {
  const cookie = await session.cookie();
  return cookie.slice(cookie.indexOf('=') + 1, cookie.indexOf(';'));
};

const request = (headers: Record<string, string>): Request =>
  new Request('https://app.test/', { headers });

describe('OwnerSession', () => {
  it('issues a locked-down cookie that does not carry the secret', async () => {
    const cookie = await session.cookie();

    expect(cookie).toContain('HttpOnly; Secure; SameSite=Strict');
    expect(cookie).not.toContain('s3cret');
  });

  it('accepts its own cookie and no other', async () => {
    expect(await session.isOwner(await issued())).toBe(true);
    expect(await session.isOwner('s3cret')).toBe(false);
    expect(await session.isOwner(undefined)).toBe(false);
  });

  it('accepts the cookie or the bearer token on a request', async () => {
    const value = await issued();

    expect(
      await session.allows(request({ cookie: `a=1; scenery_owner=${value}` })),
    ).toBe(true);
    expect(
      await session.allows(request({ authorization: 'Bearer s3cret' })),
    ).toBe(true);
    expect(await session.allows(request({ authorization: 'Bearer no' }))).toBe(
      false,
    );
    expect(await session.allows(request({}))).toBe(false);
  });

  it('is closed where there is no secret', async () => {
    const closed = new OwnerSession(undefined);

    expect(await closed.isSecret('')).toBe(false);
    expect(await closed.isOwner('')).toBe(false);
    await expect(closed.cookie()).rejects.toThrow('no secret');
  });
});
