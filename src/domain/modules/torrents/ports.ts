/**
 * @packageDocumentation
 *
 * What the torrents module needs from the outside world: a torrent source it
 * can ask about a film. The module never builds one itself. The adapters in
 * `@/domain/adapters/torrents` implement it and `@/domain/services` wires them
 * in, which keeps the module free of any vendor or HTTP code.
 */

import type { LookupResult, TorrentProviderName } from './model';

/**
 * One torrent source, such as Torrentio or apibay.
 *
 * A provider reports trouble through the `status` of the {@link LookupResult}
 * it returns. It may also throw, and the service then treats the throw as a
 * failed attempt and moves on to the next provider.
 * @public
 */
export interface TorrentProvider {
  /** Which source this is; recorded with every lookup it answers. */
  readonly name: TorrentProviderName;
  /**
   * Ask the source for the torrents of one film.
   * @param imdbId - The film's IMDb id, such as `tt0133093`.
   * @returns What the source answered, already mapped to the module's shape.
   */
  search(imdbId: string): Promise<LookupResult>;
}
