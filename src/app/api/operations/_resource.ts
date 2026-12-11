/**
 * @packageDocumentation
 *
 * Operations on the wire: the representation `/api/operations` sends.
 */

import type {
  OperationStatus,
  OperationType,
} from '@/domain/modules/operations';
import type { OperationRow } from '@/domain/modules/operations';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;

/** An operation as the API shows it. Absent members are unknown, never null. */
export interface OperationResource {
  readonly id: string;
  readonly type: OperationType;
  readonly status: OperationStatus;
  readonly parameters: unknown;
  readonly result?: unknown;
  readonly created_at: string;
  readonly finished_at?: string;
}

/**
 * How long a run may stay `running` before it is shown as failed. A run happens
 * inside one request, so one that is still unfinished after this long was cut
 * short (the Worker was stopped or redeployed) and will never write its end.
 */
export const RUN_TIMEOUT_MS = 15 * 60 * 1000;

/** The API's view of a stored operation, as of `now` (a run cut short shows as failed). */
export function operationResource(
  row: Readonly<OperationRow>,
  now: number = Date.now(),
): OperationResource {
  const abandoned =
    row.status === 'running' &&
    now - Date.parse(row.created_at) > RUN_TIMEOUT_MS;
  return {
    id: row.id,
    type: row.type,
    status: abandoned ? 'failed' : row.status,
    parameters: JSON.parse(row.parameters) as unknown,
    ...storedResult(row, abandoned),
    created_at: row.created_at,
    ...(row.finished_at === null ? {} : { finished_at: row.finished_at }),
  };
}

/** What a stored operation carries as its result, when it has one. */
interface StoredResult {
  readonly result?: unknown;
}

/** The result of a stored operation: an error if the run was cut short, none if it never ended. */
function storedResult(
  row: Readonly<OperationRow>,
  abandoned: boolean,
): StoredResult {
  if (abandoned) {
    return { result: { error: 'The run did not finish.' } };
  }
  if (row.result === null) {
    return {};
  }
  return { result: JSON.parse(row.result) as unknown };
}

/** Whether `id` has the shape of an operation id (a lowercase UUID). */
export function isOperationId(id: string): boolean {
  return UUID_PATTERN.test(id);
}
