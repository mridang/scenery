import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';

import { DELETE } from '@/app/api/push/subscriptions/[id]/route';
import { SubscriptionIds } from '@/domain/modules/push';
import { APP_MIGRATIONS } from '../../../../../helpers/db/migrations';
import {
  installCloudflareContext,
  sqliteD1,
} from '../../../../../helpers/db/sqlite-d1';
import type { DatabaseSync } from 'node:sqlite';

let raw: DatabaseSync;
let restore: () => void = () => undefined;

/** Subscribe an endpoint the way the API stores it. */
const subscribe = async (endpoint: string): Promise<void> => {
  raw
    .prepare(
      `INSERT INTO push_subscriptions (endpoint, p256dh, auth, created_at, id) VALUES (?, 'p', 'a', '2026-01-01', ?)`,
    )
    .run(endpoint, await new SubscriptionIds().subscriptionId(endpoint));
};
const size = (): number =>
  Number(
    raw.prepare('SELECT COUNT(*) AS n FROM push_subscriptions').get()?.['n'],
  );

const del = async (id: string) =>
  DELETE(
    new Request(`https://x/api/push/subscriptions/${id}`, { method: 'DELETE' }),
    {
      params: Promise.resolve({ id }),
    },
  );

beforeEach(() => {
  const made = sqliteD1(...APP_MIGRATIONS);
  raw = made.raw;
  restore = installCloudflareContext(made.d1, {});
});

afterEach(() => restore());

describe('DELETE /api/push/subscriptions/{id}', () => {
  it('204s and forgets the subscription', async () => {
    await subscribe('https://push.test/abc');
    const res = await del(
      await new SubscriptionIds().subscriptionId('https://push.test/abc'),
    );
    expect(res.status).toBe(204);
    expect(size()).toBe(0);
  });

  it.each(['abc', 'F'.repeat(64), 'f'.repeat(63), `${'f'.repeat(63)}g`])(
    '404s without looking anything up for the id %s, which cannot be a subscription',
    async (id) => {
      await subscribe('https://push.test/abc');
      const res = await del(id);
      expect(res.status).toBe(404);
      expect(size()).toBe(1);
    },
  );

  it('404s as a problem for a subscription that is not there', async () => {
    await subscribe('https://push.test/abc');
    const res = await del('f'.repeat(64));
    expect(res.status).toBe(404);
    expect(res.headers.get('content-type')).toBe('application/problem+json');
    expect(size()).toBe(1);
  });
});
