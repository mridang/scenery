/**
 * @packageDocumentation
 *
 * The rules of the push module: who is subscribed and how a push reaches them.
 * A 404 or 410 from the push service means the subscription is gone, so it is
 * dropped; a 2xx means delivered, so it is stamped. A caller that needs
 * per-subscription durability (a Workflow checkpointing each send) drives
 * {@link PushService.deliver} itself; {@link PushService.broadcast} sends to all.
 */

import type {
  BroadcastResult,
  DeliveryOutcome,
  PushPayload,
  PushSubscriptionRecord,
} from './model';
import type { PushSender, PushSubscriptionStore } from './ports';

/** Keeps the subscriptions and sends to them, pruning the ones the push service says are gone. */
export class PushService {
  /**
   * @param store - Where subscriptions are kept.
   * @param sender - Delivers one notification to one subscription.
   */
  public constructor(
    private readonly store: PushSubscriptionStore,
    private readonly sender: PushSender,
  ) {}

  /**
   * Whether the endpoint is already subscribed.
   *
   * @param endpoint - The push endpoint to look for.
   */
  public async has(endpoint: string): Promise<boolean> {
    return this.store.has(endpoint);
  }

  /**
   * Subscribe an endpoint, or refresh its keys: browsers may reissue the same
   * endpoint with rotated keys, so a second call replaces rather than fails.
   *
   * @param record - The subscription the browser gave us.
   * @param nowIso - The time of the subscription, as an ISO string.
   */
  public async subscribe(
    record: PushSubscriptionRecord,
    nowIso: string,
  ): Promise<void> {
    await this.store.upsert(record, nowIso);
  }

  /**
   * Remove the subscription with this id.
   *
   * @param id - The API id of the subscription.
   * @returns False when there was nothing to remove.
   */
  public async unsubscribe(id: string): Promise<boolean> {
    return this.store.removeById(id);
  }

  /** Every subscription, for the daily tick to send to. */
  public async list(): Promise<readonly PushSubscriptionRecord[]> {
    return this.store.listAll();
  }

  /**
   * Send to one subscription: drop it when the push service says it is gone,
   * stamp it when the push is accepted, and leave it alone on any other
   * failure so a later tick can retry.
   *
   * @param subscription - Who to send to.
   * @param payload - What to send.
   */
  public async deliver(
    subscription: PushSubscriptionRecord,
    payload: PushPayload,
  ): Promise<DeliveryOutcome> {
    const result = await this.sender.send(subscription, payload);
    if (result.gone) {
      await this.store.remove(subscription.endpoint);
      return { delivered: false, pruned: true };
    }
    const delivered = result.status >= 200 && result.status < 300;
    if (delivered) {
      await this.store.markSent(
        subscription.endpoint,
        new Date().toISOString(),
      );
    }
    return { delivered, pruned: false };
  }

  /**
   * Send `payload` to every stored subscription, one after another.
   *
   * @param payload - What to send.
   * @returns How many were accepted and how many were pruned.
   */
  public async broadcast(payload: PushPayload): Promise<BroadcastResult> {
    const subscriptions = await this.store.listAll();
    return subscriptions.reduce<Promise<BroadcastResult>>(
      async (accP, subscription) => {
        const acc = await accP;
        const { delivered, pruned } = await this.deliver(subscription, payload);
        return {
          sent: acc.sent + (delivered ? 1 : 0),
          pruned: acc.pruned + (pruned ? 1 : 0),
        };
      },
      Promise.resolve({ sent: 0, pruned: 0 }),
    );
  }
}
