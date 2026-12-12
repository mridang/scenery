/**
 * @packageDocumentation
 *
 * What the operations service needs from storage, stated as an interface so
 * the service never depends on a concrete database class.
 */

import type { OperationStatus, OperationType } from './model';
import type { operations } from './schema';

/** A stored operation as read back from the `operations` table. @public */
export type OperationRow = typeof operations.$inferSelect;

/**
 * The storage the operations service logs through. Implemented by
 * `OperationRepository`.
 * @public
 */
export interface OperationsStore {
  /**
   * Inserts a row for an operation that has just started, with status
   * `running`. `parameters` is stored as JSON text.
   */
  start(row: {
    readonly id: string;
    readonly type: OperationType;
    readonly parameters: unknown;
    readonly createdAt: string;
  }): Promise<void>;

  /**
   * Marks an operation as ended and stores its result as JSON text.
   * @param status - how it ended; never `running`
   */
  finish(
    id: string,
    status: Exclude<OperationStatus, 'running'>,
    result: unknown,
    finishedAt: string,
  ): Promise<void>;

  /** The operation with this id, or `undefined` when none was logged. */
  get(id: string): Promise<OperationRow | undefined>;
}
