/**
 * @packageDocumentation
 *
 * The torrents module: torrent lookups and their results, the quality parser
 * and the magnet links built from an info hash.
 *
 * @example
 * ```ts
 * const torrents = new TorrentsService(new TorrentRepository(db));
 * const { status } = await torrents.lookupOne('tt0133093', providers);
 * const link = buildMagnet(infoHash, title, bestTrackers());
 * ```
 */

export { TorrentsService } from './service';
export type { LookupRun } from './service';
export { TorrentRepository } from './repository';
export {
  ApibayProvider,
  TorrentioProvider,
  TorrentLookupManager,
  defaultProviders,
} from './lookup';
export type { ApibayOptions, ProviderOptions } from './lookup';
export { LOOKUP_STATUSES, QUALITIES, TORRENT_PROVIDERS } from './model';
export { torrentLookups, torrents } from './schema';
export {
  buildMagnet,
  magnetPath,
  bestTrackers,
  isValidInfoHash,
} from './magnet';
export type {
  LookupResult,
  LookupStatus,
  ParsedTorrent,
  Quality,
  ResolvedLookup,
  TorrentProvider,
  TorrentProviderName,
  TorrentRunResult,
  TorrentRunSummary,
} from './model';
