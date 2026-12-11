/**
 * @packageDocumentation
 *
 * The registered release sources, built over a transport.
 */

import { DdlvalleySource, ScnsrcSource } from './providers';
import type { Source } from './ports';

/** The sources, by slug. */
interface SourceMap {
  readonly [slug: string]: Source;
}

export class SourceRegistry {
  /**
   * Build the registered set of sources over a given transport. The caller
   * (a composition root) decides how bytes are fetched and passes a label
   * describing that path — the sources themselves stay transport-agnostic.
   * @param transport - A `fetch`-compatible transport (see `the platform transports`).
   * @param fetcherLabel - Identifier persisted on each snapshot row.
   * @returns Map of slug → {@link Source}.
   * @public
   */
  buildSources(transport: typeof fetch, fetcherLabel: string): SourceMap {
    return {
      scnsrc: new ScnsrcSource(transport, fetcherLabel),
      ddlvalley: new DdlvalleySource(transport, fetcherLabel),
    };
  }
}
