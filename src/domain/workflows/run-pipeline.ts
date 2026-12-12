/**
 * @packageDocumentation
 *
 * A pipeline run: the steps asked for, in their fixed order (scrape, enrich,
 * torrents), with one log line for the whole run. The steps not asked for are
 * skipped and reported as absent, so the result says what actually ran.
 */

import { logInfo } from '@/utils/log/log';
import { RunEnrichBatch } from './run-enrich-batch';
import { RunFindTorrents } from './run-find-torrents';
import { RunScrape } from './run-scrape';
import type {
  OperationDeps,
  PipelineRunParameters,
} from './run-operation-types';

/**
 * Run a pipeline: scrape, then enrich, then look up torrents, each only when
 * its step was asked for. The torrent lookup is capped at 200 films a run.
 */
export class RunPipeline {
  constructor(private readonly deps: OperationDeps) {}

  /**
   * Run the steps asked for and log the run's duration and sources.
   *
   * @param parameters - the checked parameters of the pipeline run
   * @returns the sources, the start and finish times, and each step's result; a step not asked for is absent
   */
  async run(
    parameters: PipelineRunParameters,
  ): Promise<Record<string, unknown>> {
    const startedAt = new Date().toISOString();
    const sourceSlugs = this.deps.sources.slugs();
    const slugs = parameters.source ? [parameters.source] : sourceSlugs;
    const pages = parameters.steps.includes('scrape')
      ? await new RunScrape(this.deps).run(parameters, slugs)
      : {};
    const enrich = parameters.steps.includes('enrich')
      ? await new RunEnrichBatch(this.deps).run()
      : undefined;
    const limit = 200;
    const torrents = parameters.steps.includes('torrents')
      ? await new RunFindTorrents(this.deps).run(parameters, limit)
      : undefined;
    const finishedAt = new Date().toISOString();
    logInfo({
      event: 'operations.pipeline_run.completed',
      sources: slugs,
      steps: [...parameters.steps],
      durationMs: Date.parse(finishedAt) - Date.parse(startedAt),
    });
    return {
      sources: slugs,
      started_at: startedAt,
      finished_at: finishedAt,
      pages,
      enrich,
      torrents,
    };
  }
}
