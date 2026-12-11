/**
 * @packageDocumentation
 *
 * OMDB enrichment domain: fetch ratings via `@/domain/omdb/client` and persist them.
 */

export { OmdbRepository } from './repository';
export { OmdbEnricher } from './enricher';
export type { OmdbSweepResult } from './enricher';
