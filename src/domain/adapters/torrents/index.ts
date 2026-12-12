/**
 * @packageDocumentation
 *
 * The torrent adapters: the clients for Torrentio and apibay, the default
 * provider chain, the release-name parser and the live tracker list. They
 * implement the `TorrentProvider` port of `@/domain/modules/torrents`, which
 * never imports them; `@/domain/services` wires them in.
 *
 * @example
 * ```ts
 * const providers = new DefaultProviders().defaultProviders(proxied, direct);
 * const trackers = await new TrackerList().bestTrackers(fetch);
 * ```
 */

export { ApibayProvider } from './apibay';
export { TorrentioProvider } from './torrentio';
export { DefaultProviders } from './default-providers';
export { TorrentNameParser } from './name-parser';
export { FALLBACK_TRACKERS, TrackerList } from './tracker-list';
export type { ApibayOptions, ProviderOptions } from './types';
