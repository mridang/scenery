/**
 * @packageDocumentation
 *
 * The `/api/operations` APIs, built on `@/lib/api`: the collection (run an
 * operation now) and the item (read one back). Both are guarded by the operator
 * token; the route files just mount their handlers.
 */

import { Api, ApiError } from '@/lib/api';
import { appOrigins } from '@/lib/cloudflare';
import { services } from '@/domain/services';
import { runOperation } from '@/domain/workflows';
import { parseOperationInput } from './_input';
import { isOperationId, operationResource } from './_resource';
import { operatorAuth } from './_operator';
import type { OperationRequest } from '@/domain/workflows';
import type { Operator } from './_operator';

/** The operator and the operation the path names, for the item API. */
interface OperationTarget extends Operator {
  readonly id: string | undefined;
}

/** `POST /api/operations`: run an operation now and record it (201 + Location). */
export const operationsCollection = new Api<Operator>({
  origin: (request) => appOrigins.of(request),
  auth: operatorAuth,
}).on('POST', {
  input: (body) => {
    const parsed = parseOperationInput(body);
    return parsed.ok
      ? { ok: true, value: parsed.request }
      : { ok: false, errors: parsed.errors };
  },
  body: {
    notObject: 'The operation must be a JSON object.',
    invalid: 'The operation is not valid.',
  },
  handle: async ({ input }: { readonly input: OperationRequest }) => {
    return operationResource(await runOperation(input, services()));
  },
  created: true,
  location: (resource) => `/api/operations/${resource.id}`,
  headers: { 'Cache-Control': 'no-store' },
});

/** `GET /api/operations/:id`: the operation and, once ended, its result. */
export const operationsItem = new Api<OperationTarget>({
  origin: (request) => appOrigins.of(request),
  auth: {
    authenticate: async (request, params) => ({
      ...(await operatorAuth.authenticate(request, params)),
      id: params['id'],
    }),
  },
}).on('GET', {
  handle: async ({ caller }: { readonly caller: OperationTarget }) => {
    const id = caller.id ?? '';
    const row = isOperationId(id)
      ? await services().operations.get(id)
      : undefined;
    if (!row) {
      throw ApiError.notFound('operation');
    }
    return operationResource(row);
  },
  headers: { 'Cache-Control': 'no-store' },
});
