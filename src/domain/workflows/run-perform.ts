/**
 * @packageDocumentation
 *
 * Dispatch an operation to the code that runs it: a pipeline run to RunPipeline,
 * an OMDB backfill to the omdb module, and a push trigger to the notify
 * workflow that starts the daily notification. What each returns is what the
 * operations log stores as the result.
 */

import { RunPipeline } from './run-pipeline';
import type { OperationDeps, OperationRequest } from './run-operation-types';

/**
 * Runs an operation of any type. It holds no state of its own: every service it
 * needs comes in through the constructor.
 */
export class RunPerform {
  constructor(private readonly deps: OperationDeps) {}

  /**
   * Run the operation asked for and return its result. An OMDB backfill reports
   * its counts in snake_case, the way the API shows them.
   *
   * @param request - the operation and its checked parameters
   * @returns the result stored on the operation's log row
   * @throws When the operation fails; the caller logs it as failed
   */
  async run(request: OperationRequest): Promise<Record<string, unknown>> {
    switch (request.type) {
      case 'pipeline_run': {
        return new RunPipeline(this.deps).run(request.parameters);
      }
      case 'omdb_backfill': {
        const swept = await this.deps.omdb.sweepPending(
          request.parameters.limit,
        );
        return {
          limit: request.parameters.limit,
          scanned: swept.scanned,
          found: swept.found,
          not_found: swept.notFound,
          errored: swept.errored,
        };
      }
      default: {
        return this.deps.notify.start();
      }
    }
  }
}
