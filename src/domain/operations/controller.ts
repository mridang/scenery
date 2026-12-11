/**
 * @packageDocumentation
 *
 * The `/api/operations` APIs, built on `@/lib/api`: the collection (run an
 * operation now) and the item (read one back). Both are guarded by the operator
 * token; the route files just mount their handlers.
 */

import { Api, ApiError } from '@/lib/api';
import { appOrigins, runtime } from '@/lib/cloudflare';
import { database } from '@/domain/db/client';
import { errorMessage, logError } from '@/utils/log';
import { parseOperationInput } from './operation-input';
import { isOperationId, operationResource } from './operation-resource';
import { OperationRepository } from './repository';
import { runOperation } from './run';
import { operatorAuth } from './operator';
import type { Operator } from './operator';
import type { OperationRequest } from './types';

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
    const db = database();
    const repository = new OperationRepository(db);
    const id = crypto.randomUUID();
    const { type, parameters } = input;
    await repository.start({
      id,
      type,
      parameters,
      createdAt: new Date().toISOString(),
    });
    try {
      const result = await runOperation(input, {
        db,
        env: runtime.env(),
      });
      await repository.finish(
        id,
        'succeeded',
        result,
        new Date().toISOString(),
      );
    } catch (error) {
      logError({
        event: 'operations.failed',
        id,
        type,
        error: errorMessage(error),
      });
      await repository.finish(
        id,
        'failed',
        { error: errorMessage(error) },
        new Date().toISOString(),
      );
    }
    return operationResource((await repository.get(id))!);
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
      ? await new OperationRepository(database()).get(id)
      : undefined;
    if (!row) {
      throw ApiError.notFound('operation');
    }
    return operationResource(row);
  },
  headers: { 'Cache-Control': 'no-store' },
});
