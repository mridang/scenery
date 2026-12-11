import { beforeEach, describe, expect, it } from '@jest/globals';

import { databaseFrom } from '@/domain/db/client';
import {
  PushNotifier,
  PushService,
  PushSubscriptionRepository,
  SubscriptionIds,
} from '@/domain/modules/push';
import { APP_MIGRATIONS } from '../../../helpers/db/migrations';
import { sqliteD1 } from '../../../helpers/db/sqlite-d1';
import type { DeliveryResult } from '@/domain/modules/push';

const ENDPOINT = 'https://push.test/abc';
const RECORD = { endpoint: ENDPOINT, p256dh: 'p', auth: 'a' };

let push: PushService;
/** The HTTP status the push service answers with. */
let status = 201;

beforeEach(() => {
  status = 201;
  const repository = new PushSubscriptionRepository(
    databaseFrom(sqliteD1(...APP_MIGRATIONS).d1),
  );
  push = new PushService(
    repository,
    new PushNotifier(
      {
        send: async (subscription): Promise<DeliveryResult> => ({
          endpoint: subscription.endpoint,
          status,
          gone: status === 410,
        }),
      },
      repository,
    ),
  );
});

describe('PushService', () => {
  it('subscribes an endpoint once and lists it', async () => {
    expect(await push.has(ENDPOINT)).toBe(false);
    await push.subscribe(RECORD, '2026-06-01T00:00:00Z');
    await push.subscribe(RECORD, '2026-06-02T00:00:00Z');

    expect(await push.has(ENDPOINT)).toBe(true);
    expect(await push.list()).toEqual([RECORD]);
  });

  it('unsubscribes by id, and says so when there is nothing to remove', async () => {
    await push.subscribe(RECORD, '2026-06-01T00:00:00Z');

    const id = await new SubscriptionIds().subscriptionId(ENDPOINT);
    const first = await push.unsubscribe(id);
    const second = await push.unsubscribe(id);

    expect([first, second]).toEqual([true, false]);
    expect(await push.list()).toEqual([]);
  });

  it('delivers to a subscription, and drops one that is gone', async () => {
    await push.subscribe(RECORD, '2026-06-01T00:00:00Z');

    expect(await push.deliver(RECORD, { title: 't', body: 'b' })).toEqual({
      delivered: true,
      pruned: false,
    });

    status = 410;
    expect(await push.deliver(RECORD, { title: 't', body: 'b' })).toEqual({
      delivered: false,
      pruned: true,
    });
    expect(await push.list()).toEqual([]);
  });
});
