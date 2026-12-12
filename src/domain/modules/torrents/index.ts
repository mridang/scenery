/**
 * @packageDocumentation
 *
 * The torrents module. It owns the `torrents` and `torrent_lookups` tables,
 * the rules for walking a chain of torrent providers for a film and keeping
 * the best answer, and the rules for magnet links.
 *
 * It exports {@link TorrentsService} and {@link TorrentRepository}, the
 * tables, the value-sets and shapes a lookup produces, the {@link Magnets}
 * helper and the {@link TorrentProvider} port. It does not talk to any torrent
 * site, fetch tracker lists or parse release names: those live in
 * `@/domain/adapters/torrents`, and the composition root hands the service the
 * providers to use.
 *
 * @example
 * ```ts
 * const torrents = new TorrentsService(new TorrentRepository(db));
 * const { status } = await torrents.lookupOne('tt0133093', providers);
 * const link = new Magnets().buildMagnet(infoHash, title, trackers);
 * ```
 */

export { TorrentsService } from './service';
export type { LookupRun } from './service';
export { TorrentRepository } from './repository';
export {
  LOOKUP_STATUSES,
  Magnets,
  QUALITIES,
  TORRENT_PROVIDERS,
} from './model';
export { torrentLookups, torrents } from './schema';
export type {
  LookupResult,
  LookupStatus,
  ParsedTorrent,
  Quality,
  ResolvedLookup,
  TorrentProviderName,
  TorrentRunResult,
  TorrentRunSummary,
} from './model';
export type { TorrentProvider } from './ports';
