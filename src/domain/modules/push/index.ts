/**
 * @packageDocumentation
 *
 * The push module: Web Push subscriptions and sending to them.
 *
 * @example
 * ```ts
 * const push = new PushService(
 *   new PushSubscriptionRepository(db),
 *   new PushNotifier(new WebPushSender(vapid), repository),
 * );
 * for (const subscription of await push.list()) {
 *   await push.deliver(subscription, payload);
 * }
 * ```
 */

export { PushService } from './service';
export { PushSubscriptionRepository } from './repository';
export { pushSubscriptions } from './schema';
export {
  PushNotifier,
  WebPushSender,
  PayloadEncryptor,
  VapidSigner,
} from './web';
export { SubscriptionIds } from './web/subscription-id';
export type {
  BroadcastResult,
  DeliveryOutcome,
  DeliveryResult,
  EncryptedPayload,
  PushPayload,
  PushSubscriptionRecord,
  PushSubscriptionStore,
  VapidConfig,
  WebPushSenderOptions,
} from './web';
