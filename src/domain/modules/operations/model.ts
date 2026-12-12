/**
 * @packageDocumentation
 *
 * What the operations module knows: what an operator can ask to run and where a
 * run is. The checked parameters of each operation belong to the workflow that
 * runs it.
 */

/** What an operator can ask `POST /api/operations` to run. */
export const OPERATION_TYPES = [
  'pipeline_run',
  'omdb_backfill',
  'push_trigger',
] as const;
/** One of {@link OPERATION_TYPES}. */
export type OperationType = (typeof OPERATION_TYPES)[number];

/** Where an operation is: running, or how it ended. */
export const OPERATION_STATUSES = ['running', 'succeeded', 'failed'] as const;
/** One of {@link OPERATION_STATUSES}. */
export type OperationStatus = (typeof OPERATION_STATUSES)[number];
