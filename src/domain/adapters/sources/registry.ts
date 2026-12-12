/**
 * @packageDocumentation
 *
 * The registered release sources, built over a transport.
 */

import { DdlvalleySource } from './providers/ddlvalley';
import { ScnsrcSource } from './providers/scnsrc';
import type { Source } from '@/domain/modules/sources';

/** The registered sources, keyed by their slug. */
interface SourceMap {
  readonly [slug: string]: Source;
}

/**
 * Knows which release sources exist and builds them over a transport. Adding
 * a tracker means registering it here.
 * @public
 */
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
