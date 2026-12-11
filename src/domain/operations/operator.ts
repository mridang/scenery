/**
 * @packageDocumentation
 *
 * Who may use the operator endpoints. The operator proves it with the
 * `CRON_SECRET` as a bearer token. Where no secret is set (local development)
 * the endpoints are open, as the manual triggers always were.
 */

import { ApiError } from '@/lib/api';
import { runtime } from '@/lib/cloudflare';
import type { Auth } from '@/lib/endpoint';
import { logError } from '@/utils/log';
import { errorContext } from '@/utils/tracing';

/** The caller of an operator endpoint: the operator, the only kind of caller there is. */
export interface Operator {
  readonly operator: true;
}

/**
 * Whether the `Authorization` header is the operator's bearer token. With no
 * secret configured every caller is the operator (local development).
 *
 * @param authorization - the `Authorization` header, if one was sent
 * @param secret - the configured `CRON_SECRET`, if one is set
 * @returns `true` when the caller may use the operator endpoints
 */
export function isOperator(
  authorization: string | null,
  secret: string | undefined,
): boolean {
  if (!secret) {
    return true;
  }
  return authorization === `Bearer ${secret}`;
}

/** Lets the operator through and refuses everyone else with a 401 that asks for a bearer token. */
export const operatorAuth: Auth<Operator> = {
  async authenticate(request) {
    const { CRON_SECRET: secret } = runtime.env();
    if (isOperator(request.headers.get('authorization'), secret)) {
      await errorContext.set({ 'auth.method': 'operator' });
      return { operator: true };
    }
    logError({
      event: 'operations.unauthorized',
      path: new URL(request.url).pathname,
    });
    throw new ApiError(
      401,
      '/problems/unauthorized',
      'Unauthorized',
      'Send the operator token as a Bearer Authorization header.',
      { headers: { 'WWW-Authenticate': 'Bearer' } },
    );
  },
};
