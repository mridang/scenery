/**
 * @packageDocumentation
 *
 * The `/api/push/subscriptions` APIs, built on `@/lib/api`: register a Web Push
 * subscription (the collection) and forget one (the item). The route files just
 * mount their handlers. A subscription endpoint is itself the secret, so the
 * APIs need no sign-in.
 */

import { Api, ApiError } from '@/lib/api';
import { appOrigins } from '@/lib/cloudflare';
import { database } from '@/domain/db/client';
import { isObject } from '@/domain/json';
import {
  isSubscriptionId,
  subscriptionId,
} from '@/domain/push/web/subscription-id';
import { PushSubscriptionRepository } from './repository';
import type { Parsed } from '@/lib/endpoint';

/** A browser `PushSubscription` that has been checked. */
interface CheckedSubscription {
  readonly endpoint: string;
  readonly p256dh: string;
  readonly auth: string;
}

/** What creating a subscription came to: the id and whether it already existed. */
interface Created {
  readonly id: string;
  readonly existed: boolean;
}

/** Check the JSON of a browser `PushSubscription`, or the messages for what was wrong. */
function checkSubscription(
  body: Readonly<Record<string, unknown>>,
): Parsed<CheckedSubscription> {
  const { endpoint, keys } = body;
  const { p256dh, auth } = isObject(keys) ? keys : {};
  const httpsEndpoint =
    typeof endpoint === 'string' && endpoint.startsWith('https://');
  const hasP256dh = typeof p256dh === 'string' && p256dh !== '';
  const hasAuth = typeof auth === 'string' && auth !== '';
  if (httpsEndpoint && hasP256dh && hasAuth) {
    return { ok: true, value: { endpoint, p256dh, auth } };
  }
  return {
    ok: false,
    errors: [
      ...(httpsEndpoint ? [] : ['endpoint: must be an https URL.']),
      ...(hasP256dh ? [] : ['keys.p256dh: required.']),
      ...(hasAuth ? [] : ['keys.auth: required.']),
    ],
  };
}

/**
 * `POST /api/push/subscriptions`: register a Web Push subscription. A repeated
 * call for the same `endpoint` replaces the keys (browsers rotate them). 201
 * with a `Location` for a new subscription, 200 for one already registered.
 */
export const subscriptionsCollection = new Api<undefined>({
  origin: (request) => appOrigins.of(request),
  auth: { authenticate: () => undefined },
}).on('POST', {
  input: checkSubscription,
  body: {
    notObject: 'The body must be a push subscription object.',
    invalid: 'The subscription is not valid.',
  },
  handle: async ({
    input: subscription,
  }: {
    readonly input: CheckedSubscription;
  }) => {
    const repo = new PushSubscriptionRepository(database());
    const existed = await repo.has(subscription.endpoint);
    await repo.upsert(subscription, new Date().toISOString());
    const created: Created = {
      id: await subscriptionId(subscription.endpoint),
      existed,
    };
    return created;
  },
  created: (result) => !result.existed,
  location: (result) => `/api/push/subscriptions/${result.id}`,
  view: (result) => ({ id: result.id }),
});

/** The subscription the path names, for the item API. */
interface SubscriptionTarget {
  readonly id: string | undefined;
}

/**
 * `DELETE /api/push/subscriptions/{id}`: forget a Web Push subscription. 204,
 * or 404 when there is no such subscription or the id cannot be one.
 */
export const subscriptionsItem = new Api<SubscriptionTarget>({
  origin: (request) => appOrigins.of(request),
  auth: { authenticate: (_request, params) => ({ id: params['id'] }) },
}).on('DELETE', {
  handle: async ({ caller }: { readonly caller: SubscriptionTarget }) => {
    const { id } = caller;
    if (!id || !isSubscriptionId(id)) {
      throw ApiError.notFound('push subscription');
    }
    const repo = new PushSubscriptionRepository(database());
    if (!(await repo.removeById(id))) {
      throw ApiError.notFound('push subscription');
    }
  },
});
