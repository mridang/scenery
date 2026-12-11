/**
 * @packageDocumentation
 *
 * The rules of the operations module: an operation is logged as running, then
 * finished once, with its result.
 */

import type { OperationStatus, OperationType } from './model';
import type { OperationRepository, OperationRow } from './repository';

/** The operator's log of runs. @public */
export class OperationsService {
  public constructor(private readonly repository: OperationRepository) {}

  /** Log an operation as running. */
  public async start(row: {
    readonly id: string;
    readonly type: OperationType;
    readonly parameters: unknown;
    readonly createdAt: string;
  }): Promise<void> {
    await this.repository.start(row);
  }

  /** Log how an operation ended, with its result. */
  public async finish(
    id: string,
    status: Exclude<OperationStatus, 'running'>,
    result: unknown,
    finishedAt: string,
  ): Promise<void> {
    await this.repository.finish(id, status, result, finishedAt);
  }

  /** The operation with this id, if it exists. */
  public async get(id: string): Promise<OperationRow | undefined> {
    return this.repository.get(id);
  }
}
