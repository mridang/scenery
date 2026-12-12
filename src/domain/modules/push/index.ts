/**
 * @packageDocumentation
 *
 * The push module: Web Push subscriptions and delivery to them.
 *
 * It owns the `push_subscriptions` table, the rule that a Gone answer drops a
 * subscription and an accepted push stamps it, and the id a subscription has
 * in the API. It exports the service, the D1 repository, the table, the
 * subscription id value object, and the data shapes and ports other code
 * needs. It does not encrypt, sign or POST anything: that is the Web Push
 * adapter's job, plugged in through {@link PushSender} by the composition root.
 *
 * @example
 * ```ts
 * const repository = new PushSubscriptionRepository(db);
 * const push = new PushService(repository, sender);
 * for (const subscription of await push.list()) {
 *   await push.deliver(subscription, { title: 'Tonight', body: 'Three films' });
 * }
 * ```
 */

export { PushService } from './service';
export { PushSubscriptionRepository } from './repository';
export { pushSubscriptions } from './schema';
export { SubscriptionIds } from './model';
export type {
  BroadcastResult,
  DeliveryOutcome,
  DeliveryResult,
  PushPayload,
  PushSubscriptionRecord,
} from './model';
export type { PushSender, PushSubscriptionStore } from './ports';
