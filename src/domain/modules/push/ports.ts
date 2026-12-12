/**
 * @packageDocumentation
 *
 * What the push module needs from outside it: somewhere to keep subscriptions
 * and something that can send one notification. The composition root satisfies
 * both, so the module never imports a database client or a vendor adapter.
 */

import type {
  DeliveryResult,
  PushPayload,
  PushSubscriptionRecord,
} from './model';

/**
 * Where subscriptions are kept. The D1 repository implements it; a test can
 * implement it over memory.
 */
export interface PushSubscriptionStore {
  /** Every active subscription. */
  listAll(): Promise<readonly PushSubscriptionRecord[]>;
  /** Whether a subscription with this endpoint exists. */
  has(endpoint: string): Promise<boolean>;
  /** Insert a subscription, or replace its keys when the endpoint exists. */
  upsert(record: PushSubscriptionRecord, nowIso: string): Promise<void>;
  /** Drop the subscription keyed by `endpoint`. Idempotent. */
  remove(endpoint: string): Promise<void>;
  /** Drop the subscription with this API id; false when there is none. */
  removeById(id: string): Promise<boolean>;
  /** Record when a subscription last received a push. */
  markSent(endpoint: string, nowIso: string): Promise<void>;
}

/**
 * Sends one notification to one subscription. The Web Push adapter implements
 * it; the module only reads the status it reports.
 */
export interface PushSender {
  /**
   * Send `payload` to `subscription`.
   *
   * @returns What the push service answered, including whether the
   * subscription is gone.
   */
  send(
    subscription: PushSubscriptionRecord,
    payload: PushPayload,
  ): Promise<DeliveryResult>;
}
