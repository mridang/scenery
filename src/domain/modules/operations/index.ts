/**
 * @packageDocumentation
 *
 * The operations module: the operator's log of runs.
 *
 * @example
 * ```ts
 * const operations = new OperationsService(new OperationRepository(db));
 * await operations.start({ id, type: 'pipeline_run', parameters: {}, createdAt });
 * await operations.finish(id, 'succeeded', { ok: true }, finishedAt);
 * ```
 */

export { OperationsService } from './service';
export { OperationRepository } from './repository';
export { OPERATION_STATUSES, OPERATION_TYPES } from './model';
export { operations } from './schema';
export type { OperationRow } from './repository';
export type { OperationStatus, OperationType } from './model';
