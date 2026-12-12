/**
 * @packageDocumentation
 *
 * What the torrents module knows: the value-sets a release name and a provider
 * chain produce, the shape every provider emits, the summary of a lookup run
 * and the rules for turning an info hash into a magnet link.
 */

/** Video qualities a release name can be recognised as; null means unknown. @public */
export const QUALITIES = ['2160p', '1080p', '720p', '480p'] as const;
/** One of {@link QUALITIES}. @public */
export type Quality = (typeof QUALITIES)[number];

/** How a torrent lookup for a film ended. @public */
export const LOOKUP_STATUSES = ['success', 'empty', 'error'] as const;
/** One of {@link LOOKUP_STATUSES}. @public */
export type LookupStatus = (typeof LOOKUP_STATUSES)[number];

/** The torrent sources that can answer a lookup. @public */
export const TORRENT_PROVIDERS = ['apibay', 'torrentio'] as const;
/** One of {@link TORRENT_PROVIDERS}. @public */
export type TorrentProviderName = (typeof TORRENT_PROVIDERS)[number];

/**
 * The one shape every provider maps its answer to, so the rest of the system
 * never sees a vendor format.
 * @public
 */
export interface ParsedTorrent {
  /** Lower-case info hash that identifies the torrent. */
  readonly infoHash: string;
  /** Display title, cleaned up where the provider allows it. */
  readonly title: string;
  /** The title exactly as the provider sent it. */
  readonly rawTitle: string;
  /** The site the provider says the torrent came from, such as `TPB`; null when it does not say. */
  readonly source: string | null;
  /** Seeder count, or null when the provider did not report one. */
  readonly seeders: number | null;
  /** Size in bytes, or null when the provider did not report one. */
  readonly sizeBytes: number | null;
  /** Detected video quality, or null when the name does not say. */
  readonly quality: Quality | null;
  /** True when the name marks the release as HDR or Dolby Vision. */
  readonly isHdr: boolean;
  /** True when the name marks the release as a remux. */
  readonly isRemux: boolean;
}

/**
 * What one provider answered for one film.
 * @public
 */
export interface LookupResult {
  /** Whether the provider found torrents, found none, or failed. */
  readonly status: LookupStatus;
  /** The torrents found; empty unless the status is `success`. */
  readonly torrents: readonly ParsedTorrent[];
  /** The provider's response body, kept so a bad answer can be inspected later. */
  readonly rawResponse: string;
  /** The HTTP status of the answer, when there was one. */
  readonly httpStatus?: number;
  /** Why the lookup failed, when it did. */
  readonly error?: string;
}

/**
 * The outcome of walking a provider chain for one film.
 * @public
 */
export interface ResolvedLookup {
  /** The provider whose answer was kept. */
  readonly provider: TorrentProviderName;
  /** The answer that was kept. */
  readonly result: LookupResult;
  /** Every provider that was asked, in order, with how each one fared. */
  readonly attempted: readonly {
    readonly provider: TorrentProviderName;
    readonly status: LookupStatus;
    readonly error?: string;
  }[];
}

/** What one run of torrent lookups came to. @public */
export interface TorrentRunSummary {
  /** How many films were looked up. */
  readonly scanned: number;
  /** How many of them found torrents. */
  readonly success: number;
  /** How many found none. */
  readonly empty: number;
  /** How many failed on every provider. */
  readonly errors: number;
  /** How many torrents are stored in total after the run. */
  readonly totalStored: number;
  /** How many films were held back because they were looked up too recently. */
  readonly skippedTooFresh: number;
  /** How many films each provider answered. */
  readonly byProvider: Record<string, number>;
}

/** {@link TorrentRunSummary} plus whether more candidates remain. @public */
export type TorrentRunResult = TorrentRunSummary & {
  /** True if the per-run candidate cap was hit; more may remain. */
  readonly exhausted: boolean;
};

const HEX_40 = /^[a-fA-F0-9]{40}$/u;
const BASE32_32 = /^[A-Z2-7]{32}$/iu;

/**
 * The rules for magnet links: which info hashes are acceptable, how a link is
 * assembled and where the magnet endpoint lives. The page points each download
 * at the endpoint so the tracker list can be fetched fresh on click, while the
 * RSS feed embeds a complete link because automated clients do not follow an
 * HTTP redirect to a magnet reliably.
 * @public
 */
export class Magnets {
  /**
   * Check that a string could be a BitTorrent info hash, so it is safe to put
   * in a link or a path.
   * @param hash - The candidate, as received from a URL or a database row.
   * @returns True for a 40-character hex hash or a 32-character base32 hash.
   */
  public isValidInfoHash(hash: string): boolean {
    return HEX_40.test(hash) || BASE32_32.test(hash);
  }

  /**
   * Assemble a `magnet:` link.
   * @param infoHash - A hash that passed {@link Magnets.isValidInfoHash}.
   * @param name - Display name for the download; omitted from the link when null or empty.
   * @param trackers - Tracker announce URLs; each is added URL-encoded.
   * @returns The complete magnet link.
   */
  public buildMagnet(
    infoHash: string,
    name: string | null,
    trackers: readonly string[],
  ): string {
    const displayNameParameter =
      name === null || name === '' ? '' : `&dn=${encodeURIComponent(name)}`;
    const trackerParams = trackers
      .map((tracker) => `&tr=${encodeURIComponent(tracker)}`)
      .join('');
    return `magnet:?xt=urn:btih:${infoHash}${displayNameParameter}${trackerParams}`;
  }

  /**
   * The site-relative address of the magnet endpoint for one torrent, which
   * answers with a redirect to the full magnet link.
   * @param infoHash - The torrent's info hash.
   * @param name - Display name passed along as `dn`; left out when null or empty.
   * @returns A path such as `/magnet/<hash>?dn=...`.
   */
  public magnetPath(infoHash: string, name: string | null): string {
    const query =
      name === null || name === '' ? '' : `?dn=${encodeURIComponent(name)}`;
    return `/magnet/${infoHash}${query}`;
  }
}
