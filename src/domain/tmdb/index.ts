/**
 * @packageDocumentation
 *
 * TMDB enrichment domain: the enricher, its repository, and the composition
 * helper that wires them to the TMDB client (`@/domain/tmdb/client`) and a transport.
 */

import { TmdbClient } from '@/domain/tmdb/client';
import { TmdbEnricher } from './enricher';
import { TmdbRepository } from './repository';
import type { Database } from '@/domain/db/client';

export { TmdbEnricher } from './enricher';
export { TmdbRepository } from './repository';

/**
 * Convenience constructor that wires {@link TmdbClient},
 * {@link TmdbRepository}, and {@link TmdbEnricher} from a database, an
 * environment, and an injected transport. The composition root chooses the
 * transport (see `@/domain/transport`) so the TMDB client stays HTTP-agnostic.
 * @public
 */
export function buildEnricher(
  db: Database,
  env: CloudflareEnv,
  transport: typeof fetch,
): TmdbEnricher {
  return new TmdbEnricher(
    new TmdbClient({ apiKey: env.TMDB_API_KEY }, transport),
    new TmdbRepository(db),
  );
}
