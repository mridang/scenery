/**
 * @packageDocumentation
 *
 * The default chain of torrent providers and which transport each one gets.
 */

import { ApibayProvider } from './apibay';
import { TorrentioProvider } from './torrentio';
import type { TorrentProvider } from '@/domain/modules/torrents';

/**
 * Builds the provider chain the app uses, so the choice of providers and
 * transports is made in one place.
 * @public
 */
export class DefaultProviders {
  /**
   * The default chain: Torrentio first (deepest catalogue), then apibay
   * (The Pirate Bay) as a free fallback.
   *
   * Torrentio answers fine from a Worker's egress IP, so it gets the direct
   * transport. Apibay blocks Worker IPs and needs the proxied one. Splitting
   * them spends the ScrapingAnt 1-concurrent free-tier budget only when the
   * primary provider misses, so a Torrentio success costs no ScrapingAnt call.
   * @param proxied - Transport routed through ScrapingAnt, for geoblocked endpoints.
   * @param direct - Transport that hits the upstream directly. Defaults to
   * the proxied one so existing callers keep working.
   * @returns The providers in the order they should be asked.
   */
  public defaultProviders(
    proxied: typeof fetch,
    direct: typeof fetch = proxied,
  ): readonly TorrentProvider[] {
    return [new TorrentioProvider({}, direct), new ApibayProvider({}, proxied)];
  }
}
