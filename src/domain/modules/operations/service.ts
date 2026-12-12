/**
 * @packageDocumentation
 *
 * The rules of the operations module: an operation is logged as running, then
 * finished once, with its result.
 */

import type { OperationStatus, OperationType } from './model';
import type { OperationRow, OperationsStore } from './ports';

/**
 * Lets the app log an operator run when it starts, record how it ended, and
 * read it back by id.
 * @public
 */
export class OperationsService {
  /**
   * @param repository - Where operation records are kept.
   */
  public constructor(private readonly repository: OperationsStore) {}

  /** Logs an operation as running; call once, before the work begins. */
  public async start(row: {
    readonly id: string;
    readonly type: OperationType;
    readonly parameters: unknown;
    readonly createdAt: string;
  }): Promise<void> {
    await this.repository.start(row);
  }

  /** Logs how an operation ended, with its result; call once per run. */
  public async finish(
    id: string,
    status: Exclude<OperationStatus, 'running'>,
    result: unknown,
    finishedAt: string,
  ): Promise<void> {
    await this.repository.finish(id, status, result, finishedAt);
  }

  /** The logged operation with this id, or `undefined` if none exists. */
  public async get(id: string): Promise<OperationRow | undefined> {
    return this.repository.get(id);
  }
}
