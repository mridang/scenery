/**
 * @packageDocumentation
 *
 * The data shapes of the push module and the one value object it owns: the id
 * a subscription has in the API. Everything here is plain data or pure
 * computation, so the service, the repository, the adapters and the callers
 * can all share it without sharing behaviour.
 */

/** A browser's Web Push subscription as stored: where to POST and the keys to encrypt with. */
export interface PushSubscriptionRecord {
  /** The push service URL the browser gave us; unique per browser install. */
  readonly endpoint: string;
  /** The browser's P-256 public key, base64url. */
  readonly p256dh: string;
  /** The browser's 16-byte auth secret, base64url. */
  readonly auth: string;
}

/** The JSON the client's service worker receives and turns into a notification. */
export interface PushPayload {
  /** The notification headline. */
  readonly title: string;
  /** The notification text. */
  readonly body: string;
  /** An image to show, when the browser supports it. */
  readonly image?: string;
  /** Notifications with the same tag replace each other instead of piling up. */
  readonly tag?: string;
  /** Where a click on the notification goes. */
  readonly url?: string;
}

/** What the push service answered to one send. */
export interface DeliveryResult {
  /** The endpoint that was sent to. */
  readonly endpoint: string;
  /** The HTTP status the push service answered with. */
  readonly status: number;

  /** True on 404 or 410: the subscription is gone and must be dropped. */
  readonly gone: boolean;
}

/** What delivering to one subscription came to. */
export interface DeliveryOutcome {
  /** True when the push service accepted it (2xx). */
  readonly delivered: boolean;
  /** True when the subscription was gone (404/410) and was removed. */
  readonly pruned: boolean;
}

/** What a broadcast to every subscription came to. */
export interface BroadcastResult {
  /** How many subscriptions accepted the push. */
  readonly sent: number;
  /** How many gone subscriptions were dropped. */
  readonly pruned: number;
}

/** The pattern of a subscription id: 64 lowercase hex digits. */
const SUBSCRIPTION_ID_PATTERN = /^[0-9a-f]{64}$/u;

/**
 * The id of a push subscription as the API shows it: the lowercase hex SHA-256
 * of its endpoint. The endpoint is a long, secret-ish URL that does not belong
 * in a path, and a browser can always recompute the id from the subscription it
 * holds, so the id needs no lookup table.
 */
export class SubscriptionIds {
  /**
   * Whether `id` has the shape of a subscription id.
   *
   * @param id - Any string, such as a path segment from a request.
   * @returns True for exactly 64 lowercase hex digits.
   */
  public isSubscriptionId(id: string): boolean {
    return SUBSCRIPTION_ID_PATTERN.test(id);
  }

  /**
   * Derive the id of a subscription.
   *
   * @param endpoint - The subscription's push endpoint.
   * @returns The lowercase hex SHA-256 of the endpoint.
   */
  public async subscriptionId(endpoint: string): Promise<string> {
    const digest = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(endpoint),
    );
    return Array.from(new Uint8Array(digest), (b) =>
      b.toString(16).padStart(2, '0'),
    ).join('');
  }

  /**
   * Find the stored endpoint an id was made from. The id is a hash, so it
   * cannot be looked up directly; the table is small (one row per installed
   * browser), so the caller passes the candidates.
   *
   * @param endpoints - The endpoints to search.
   * @param id - The id to match.
   * @returns The matching endpoint, or undefined when none hashes to `id`.
   */
  public async endpointForId(
    endpoints: readonly string[],
    id: string,
  ): Promise<string | undefined> {
    const ids = await Promise.all(
      endpoints.map(async (endpoint) => this.subscriptionId(endpoint)),
    );
    return endpoints.find((_endpoint, index) => ids[index] === id);
  }
}
