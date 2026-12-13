/**
 * @packageDocumentation
 *
 * The tracker list used to build magnet links. The page points each download
 * at the `/magnet/<hash>` endpoint, which builds the link on click with a
 * freshly fetched "best trackers" list. That keeps the rendered HTML small and
 * the trackers current. The RSS feed embeds a self-contained magnet instead,
 * because automated clients do not follow an HTTP redirect to a magnet
 * reliably.
 */

/**
 * Trackers used when the live list cannot be fetched: a small, stable set of
 * well-known public UDP trackers.
 * @public
 */
export const FALLBACK_TRACKERS: readonly string[] = [
  'udp://tracker.opentrackr.org:1337/announce',
  'udp://open.demonii.com:1337/announce',
  'udp://tracker.openbittorrent.com:6969/announce',
  'udp://exodus.desync.com:6969/announce',
];

const TRACKERS_URL = 'https://cf.trackerslist.com/best.txt';
const TRACKERS_TTL_MS = 6 * 60 * 60 * 1000;

/** The per-isolate memo of the last successful fetch. */
class TrackerMemo {
  private entry: { at: number; trackers: readonly string[] } | null = null;

  /** The remembered list, or `null` when none is stored. */
  public get(): { at: number; trackers: readonly string[] } | null {
    return this.entry;
  }

  /** Remembers a list fetched at `at`, replacing any earlier one. */
  public set(entry: { at: number; trackers: readonly string[] } | null): void {
    this.entry = entry;
  }
}

const memo = new TrackerMemo();

/**
 * Fetches the current list of good public trackers, from a Cloudflare-hosted
 * mirror of ngosang/trackerslist, and remembers it for six hours per isolate
 * so a burst of clicks does not refetch it.
 * @public
 */
export class TrackerList {
  /** Forget the remembered list. Exists so tests can start from a cold isolate. */
  public resetTrackerCache(): void {
    memo.set(null);
  }

  /**
   * The current "best trackers" list, fetched live and remembered. Any failure
   * (network, non-200, empty body) falls back to {@link FALLBACK_TRACKERS}, so
   * a magnet can always be built.
   * @param transport - The fetch to use, so the caller picks the network path
   * and tests can supply a stub.
   * @returns Tracker announce URLs, never empty.
   */
  public async bestTrackers(
    transport: typeof fetch,
  ): Promise<readonly string[]> {
    const now = Date.now();
    const cached = memo.get();
    if (cached !== null && now - cached.at < TRACKERS_TTL_MS) {
      return cached.trackers;
    }
    try {
      const response = await transport(TRACKERS_URL);
      if (!response.ok) {
        throw new Error(`tracker list HTTP ${response.status}`);
      }
      const body = await response.text();
      const trackers = body
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.length > 0);
      if (trackers.length === 0) {
        throw new Error('tracker list empty');
      }
      memo.set({ at: now, trackers });
      return trackers;
    } catch {
      return FALLBACK_TRACKERS;
    }
  }
}
