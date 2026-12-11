/**
 * @packageDocumentation
 *
 * The rules of the push module: who is subscribed and how a push reaches them.
 */

import type { PushNotifier } from './web';
import type { DeliveryOutcome } from './web';
import type { PushPayload, PushSubscriptionRecord } from './web';
import type { PushSubscriptionRepository } from './repository';

/** Web Push subscriptions and delivery. @public */
export class PushService {
  public constructor(
    private readonly repository: PushSubscriptionRepository,
    private readonly notifier: PushNotifier,
  ) {}

  /** Whether the endpoint is already subscribed. */
  public async has(endpoint: string): Promise<boolean> {
    return this.repository.has(endpoint);
  }

  /** Subscribe (or refresh the keys of) an endpoint. */
  public async subscribe(
    record: PushSubscriptionRecord,
    nowIso: string,
  ): Promise<void> {
    await this.repository.upsert(record, nowIso);
  }

  /** Remove the subscription with this id; false when there is none. */
  public async unsubscribe(id: string): Promise<boolean> {
    return this.repository.removeById(id);
  }

  /** Every subscription. */
  public async list(): Promise<readonly PushSubscriptionRecord[]> {
    return this.repository.listAll();
  }

  /** Send to one subscription: drop it when gone, stamp it on success. */
  public async deliver(
    subscription: PushSubscriptionRecord,
    payload: PushPayload,
  ): Promise<DeliveryOutcome> {
    return this.notifier.deliver(subscription, payload);
  }
}
