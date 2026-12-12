/**
 * @packageDocumentation
 *
 * Tests for the push service: subscribing, unsubscribing, delivering and pruning.
 */

import { beforeEach, describe, expect, it } from '@jest/globals';

import { databaseFrom } from '@/domain/db/client';
import {
  PushService,
  PushSubscriptionRepository,
  SubscriptionIds,
} from '@/domain/modules/push';
import { APP_MIGRATIONS } from '../../../helpers/db/migrations';
import { sqliteD1 } from '../../../helpers/db/sqlite-d1';
import type {
  DeliveryResult,
  PushPayload,
  PushSender,
  PushSubscriptionRecord,
  PushSubscriptionStore,
} from '@/domain/modules/push';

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
  push = new PushService(repository, {
    send: async (subscription): Promise<DeliveryResult> => ({
      endpoint: subscription.endpoint,
      status,
      gone: status === 410,
    }),
  });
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

const PAYLOAD: PushPayload = { title: 't', body: 'b' };

function record(endpoint: string): PushSubscriptionRecord {
  return { endpoint, p256dh: 'p', auth: 'a' };
}

/** A store that records what the notifier did to it. */
class FakeStore implements PushSubscriptionStore {
  public readonly removed: string[] = [];
  public readonly marked: string[] = [];
  public constructor(private readonly records: PushSubscriptionRecord[]) {}
  public async listAll(): Promise<readonly PushSubscriptionRecord[]> {
    return this.records;
  }
  public async has(): Promise<boolean> {
    return false;
  }
  public async upsert(): Promise<void> {}
  public async removeById(): Promise<boolean> {
    return false;
  }
  public async remove(endpoint: string): Promise<void> {
    this.removed.push(endpoint);
  }
  public async markSent(endpoint: string): Promise<void> {
    this.marked.push(endpoint);
  }
}

/** A sender that answers each endpoint with a fixed HTTP status. */
function senderReturning(
  statusByEndpoint: Readonly<Record<string, number>>,
): PushSender {
  return {
    send: async (
      subscription: PushSubscriptionRecord,
    ): Promise<DeliveryResult> => {
      const code = statusByEndpoint[subscription.endpoint] ?? 201;
      return {
        endpoint: subscription.endpoint,
        status: code,
        gone: code === 404 || code === 410,
      };
    },
  };
}

describe('PushService.deliver (against a store)', () => {
  it('stamps a subscription that the push service accepted', async () => {
    const store = new FakeStore([record('https://push.test/a')]);
    const service = new PushService(
      store,
      senderReturning({ 'https://push.test/a': 201 }),
    );
    const outcome = await service.deliver(
      record('https://push.test/a'),
      PAYLOAD,
    );
    expect(outcome).toEqual({ delivered: true, pruned: false });
    expect(store.marked).toEqual(['https://push.test/a']);
    expect(store.removed).toEqual([]);
  });

  it('drops a subscription the push service reports as gone', async () => {
    const store = new FakeStore([record('https://push.test/gone')]);
    const service = new PushService(
      store,
      senderReturning({ 'https://push.test/gone': 410 }),
    );
    const outcome = await service.deliver(
      record('https://push.test/gone'),
      PAYLOAD,
    );
    expect(outcome).toEqual({ delivered: false, pruned: true });
    expect(store.removed).toEqual(['https://push.test/gone']);
    expect(store.marked).toEqual([]);
  });

  it('neither stamps nor drops on a retryable failure', async () => {
    const store = new FakeStore([record('https://push.test/503')]);
    const service = new PushService(
      store,
      senderReturning({ 'https://push.test/503': 503 }),
    );
    const outcome = await service.deliver(
      record('https://push.test/503'),
      PAYLOAD,
    );
    expect(outcome).toEqual({ delivered: false, pruned: false });
    expect(store.removed).toEqual([]);
    expect(store.marked).toEqual([]);
  });
});

describe('PushService.broadcast', () => {
  it('tallies the sent and the pruned across every stored subscription', async () => {
    const store = new FakeStore([
      record('https://push.test/ok'),
      record('https://push.test/gone'),
      record('https://push.test/err'),
    ]);
    const service = new PushService(
      store,
      senderReturning({
        'https://push.test/ok': 201,
        'https://push.test/gone': 404,
        'https://push.test/err': 500,
      }),
    );
    const result = await service.broadcast(PAYLOAD);
    expect(result).toEqual({ sent: 1, pruned: 1 });
    expect(store.marked).toEqual(['https://push.test/ok']);
    expect(store.removed).toEqual(['https://push.test/gone']);
  });
});
