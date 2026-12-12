/**
 * @packageDocumentation
 *
 * D1-backed record of operator operations: one row when a run starts, updated
 * when it ends, read back by `GET /api/operations/{id}`.
 */

import { eq } from 'drizzle-orm';

import { operations } from './schema';
import type { Database } from '@/lib/cloudflare';
import type { OperationStatus, OperationType } from './model';
import type { OperationRow, OperationsStore } from './ports';

/** Inserts, finishes and reads operation rows in the `operations` table. */
export class OperationRepository implements OperationsStore {
  /**
   * @param db - The D1 database the operation log lives in.
   */
  public constructor(private readonly db: Database) {}

  /** Inserts the row for an operation that has started, as `running`. */
  public async start(row: {
    readonly id: string;
    readonly type: OperationType;
    readonly parameters: unknown;
    readonly createdAt: string;
  }): Promise<void> {
    const write = this.db.insert(operations).values({
      id: row.id,
      type: row.type,
      status: 'running',
      parameters: JSON.stringify(row.parameters),
      created_at: row.createdAt,
    });
    await write;
  }

  /** Stores the end status, result and finish time of an operation. */
  public async finish(
    id: string,
    status: Exclude<OperationStatus, 'running'>,
    result: unknown,
    finishedAt: string,
  ): Promise<void> {
    await this.db
      .update(operations)
      .set({ status, result: JSON.stringify(result), finished_at: finishedAt })
      .where(eq(operations.id, id));
  }

  /** The operation with this id, or `undefined` when none was logged. */
  public async get(id: string): Promise<OperationRow | undefined> {
    const [row] = await this.db
      .select()
      .from(operations)
      .where(eq(operations.id, id));
    return row;
  }
}
