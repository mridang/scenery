/**
 * @packageDocumentation
 *
 * The operations module: the operator's log of runs. It owns the `operations`
 * table and exports the service, its repository, the table and the type and
 * status vocabularies. It does not run operations or check their parameters;
 * the workflow that runs each one does.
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
export type { OperationRow, OperationsStore } from './ports';
export type { OperationStatus, OperationType } from './model';
