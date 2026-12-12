/**
 * @packageDocumentation
 *
 * The people module: the directors and cast members credited on the stored
 * films, each with a prestige score.
 *
 * It owns the `tmdb_people` table. {@link PeopleService} finds which credited
 * people are missing, fetches their filmography and stores a log-scale
 * prestige score. It does not read the films: it asks a {@link MovieReferences}
 * port, which the composition root satisfies from the tmdb module, and it
 * fetches through a {@link PersonSource}, which the TMDB adapter implements.
 *
 * @example
 * ```ts
 * const people = new PeopleService(client, new PeopleRepository(db), references);
 * const pending = await people.listPendingIds(12);
 * await people.enrichOne(pending[0]);
 * ```
 */

export { PeopleService } from './service';
export { PeopleRepository } from './repository';
export type { MovieReferences, PersonSource } from './ports';
export { Prestige, TmdbPersonResponseSchema } from './model';
export type { PrestigeScore, TmdbPersonResponse } from './model';
export { tmdbPeople } from './schema';
