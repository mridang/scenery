/**
 * @packageDocumentation
 *
 * The id of a push subscription as it appears in `/api/users/self/push/subscriptions/{id}`:
 * the lowercase hex SHA-256 of its endpoint. The endpoint itself is a long,
 * secret-ish URL that does not belong in a path, and a browser can always
 * recompute the id from the subscription it holds.
 */

/** The pattern of a subscription id: 64 lowercase hex digits. */
const SUBSCRIPTION_ID_PATTERN = /^[0-9a-f]{64}$/u;

export class SubscriptionIds {
  /** Whether `id` has the shape of a {@link subscriptionId}: 64 lowercase hex digits. */
  isSubscriptionId(id: string): boolean {
    return SUBSCRIPTION_ID_PATTERN.test(id);
  }

  /** The id for a subscription `endpoint`. */
  async subscriptionId(endpoint: string): Promise<string> {
    const digest = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(endpoint),
    );
    return Array.from(new Uint8Array(digest), (b) =>
      b.toString(16).padStart(2, '0'),
    ).join('');
  }

  /**
   * The stored endpoint whose {@link subscriptionId} is `id`, if there is one.
   * The id is a hash, so it cannot be looked up directly; the table is small (one
   * row per installed browser).
   */
  async endpointForId(
    endpoints: readonly string[],
    id: string,
  ): Promise<string | undefined> {
    const ids = await Promise.all(
      endpoints.map(async (endpoint) => this.subscriptionId(endpoint)),
    );
    return endpoints.find((_endpoint, index) => ids[index] === id);
  }
}
