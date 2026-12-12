/**
 * @packageDocumentation
 *
 * Doing what an operation asks for, and logging it. Each operation is the work
 * the manual triggers used to do: a pipeline run (scrape, enrich, look up
 * torrents), an OMDB backfill, a start of the daily notification. They run to
 * the end inside the request, and what they return is stored as the
 * operation's result (snake_case, as the API shows it). It changes the
 * operations log and every module the pipeline touches.
 */

import { errorMessage, logError } from '@/utils/log';
import { RunPerform } from './run-perform';
import type { OperationRow } from '@/domain/modules/operations';
import type { OperationDeps, OperationRequest } from './run-operation-types';

/**
 * The entry point for running operations. Each call to `run` logs the operation
 * as started, runs it, then logs it as succeeded or failed, and returns the row
 * as it now stands in the log.
 */
export class RunOperation {
  /**
   * @param deps - the services the operations drive, as far as they drive them
   */
  constructor(private readonly deps: OperationDeps) {}

  /**
   * Run an operation now and log it: started, then succeeded with its result or
   * failed with the error.
   *
   * @param request - the operation and its checked parameters
   * @returns the operation's row as logged
   */
  async run(request: OperationRequest): Promise<OperationRow> {
    const id = crypto.randomUUID();
    const { type, parameters } = request;
    await this.deps.operations.start({
      id,
      type,
      parameters,
      createdAt: new Date().toISOString(),
    });
    try {
      const result = await new RunPerform(this.deps).run(request);
      await this.deps.operations.finish(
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
      await this.deps.operations.finish(
        id,
        'failed',
        { error: errorMessage(error) },
        new Date().toISOString(),
      );
    }
    return (await this.deps.operations.get(id))!;
  }
}
