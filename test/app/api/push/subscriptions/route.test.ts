import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';

import { POST } from '@/app/api/push/subscriptions/route';
import { SubscriptionIds } from '@/domain/modules/push';
import { APP_MIGRATIONS } from '../../../../helpers/db/migrations';
import {
  installCloudflareContext,
  sqliteD1,
} from '../../../../helpers/db/sqlite-d1';
import insecure from '../../../../fixtures/app-urls.json';
import type { DatabaseSync } from 'node:sqlite';

let raw: DatabaseSync;
let restore: () => void = () => undefined;

/** The stored keys of an endpoint, if it is subscribed. */
const stored = (
  endpoint: string,
): { p256dh: unknown; auth: unknown } | undefined => {
  const row = raw
    .prepare('SELECT p256dh, auth FROM push_subscriptions WHERE endpoint = ?')
    .get(endpoint);
  return row === undefined
    ? undefined
    : { p256dh: row['p256dh'], auth: row['auth'] };
};
const size = (): number =>
  Number(
    raw.prepare('SELECT COUNT(*) AS n FROM push_subscriptions').get()?.['n'],
  );

const ENDPOINT = 'https://push.test/abc';
const GOOD = { endpoint: ENDPOINT, keys: { p256dh: 'p', auth: 'a' } };

const post = (body: unknown, type = 'application/json'): Request =>
  new Request('https://x/api/push/subscriptions', {
    method: 'POST',
    headers: { 'content-type': type },
    body: JSON.stringify(body),
  });

beforeEach(() => {
  const made = sqliteD1(...APP_MIGRATIONS);
  raw = made.raw;
  restore = installCloudflareContext(made.d1, {});
});

afterEach(() => restore());

describe('POST /api/push/subscriptions', () => {
  it('201s a new subscription with its Location and id', async () => {
    const res = await POST(post(GOOD));
    const id = await new SubscriptionIds().subscriptionId(ENDPOINT);
    expect(res.status).toBe(201);
    expect(res.headers.get('location')).toBe(
      `https://x/api/push/subscriptions/${id}`,
    );
    expect(await res.json()).toEqual({ id });
    expect(stored(ENDPOINT)).toEqual({ p256dh: 'p', auth: 'a' });
  });

  it('200s a subscription that was already registered, with the new keys', async () => {
    await POST(post(GOOD));
    const res = await POST(
      post({ endpoint: ENDPOINT, keys: { p256dh: 'p2', auth: 'a2' } }),
    );
    expect(res.status).toBe(200);
    expect(stored(ENDPOINT)).toEqual({ p256dh: 'p2', auth: 'a2' });
  });

  it.each([
    [{ keys: GOOD.keys }, 'endpoint: must be an https URL.'],
    [
      { endpoint: insecure.pushEndpoint, keys: GOOD.keys },
      'endpoint: must be an https URL.',
    ],
    [{ endpoint: ENDPOINT }, 'keys.p256dh: required.'],
    [{ endpoint: ENDPOINT, keys: { p256dh: 'p' } }, 'keys.auth: required.'],
  ])('400s %j with %s', async (body, error) => {
    const res = await POST(post(body));
    expect(res.status).toBe(400);
    expect(res.headers.get('content-type')).toBe('application/problem+json');
    const { errors } = await res.json<{ errors: string[] }>();
    expect(errors).toContain(error);
    expect(size()).toBe(0);
  });

  it('415s for a body that is not JSON', async () => {
    const res = await POST(post(GOOD, 'text/plain'));
    expect(res.status).toBe(415);
  });
});
