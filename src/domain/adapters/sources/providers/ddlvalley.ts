/**
 * @packageDocumentation
 *
 * The ddlvalley.me adapter: downloads its movie listing and turns each post
 * into an extracted release for the sources module.
 */

import { PageRequester } from '../request-page';
import { HtmlScan } from './html-scan';
import type {
  ExtractedRelease,
  FetchResult,
  Source,
} from '@/domain/modules/sources';

const BASE_URL = 'https://www.ddlvalley.me/category/movies/';

const POST_RE = /class="post br5 cl"\s+id="post-(\d+)"/gu;
const IMDB_RE = /imdb\.com\/title\/(tt\d+)/iu;
const DATE_RE = /<span class="date">([^<]+)<\/span>/u;
const AUTHOR_RE = /<span class="author">\s*<a[^>]*>([^<]+)<\/a>/u;
const CATEGORY_RE = /rel="category tag"[^>]*>([^<]+)</gu;
const IMG_RE = /<div class="poster[^"]*">\s*<img[^>]+src="([^"]+)"/u;
const PLOT_RE = /<div class="plot">([\s\S]*?)<\/div>/u;

/**
 * Finds the download link of a ddlvalley post without a backtracking regex, so
 * hostile HTML cannot make parsing slow.
 * @public
 */
export class DdlvalleyLinks {
  /**
   * The first `<a href="URL" ... title="Download TITLE"` of a chunk as
   * `[url, title]`; reads the same as `/<a\s+href="([^"]+)"[^>]*title="Download\s+([^"]+)"/`.
   * @param chunk - The HTML of one post.
   * @returns The link target and title, or `undefined` when the post has no download link.
   */
  findDownloadLink(chunk: string): [string, string] | undefined {
    return chunk
      .matchAll(/<a/gu)
      .map(({ index: at }): [string, string] | undefined => {
        const link = HtmlScan.hrefAfter(chunk, at, '<a');
        const title = link
          ? HtmlScan.titleInTag(chunk, link.end, 'title="Download')
          : undefined;
        return link && title ? [link.href, title.value] : undefined;
      })
      .find((found) => found !== undefined);
  }
}

/**
 * Turns ddlvalley's display date into an ISO string, or `undefined` when it does
 * not parse. The observed format is "Jun 7th, 2026" with no time of day.
 */
function parseDdlvalleyDate(raw: string | undefined): string | undefined {
  if (raw === undefined) {
    return undefined;
  }
  return HtmlScan.toIsoDate(raw.replace(HtmlScan.ORDINAL_SUFFIX, '$1').trim());
}

/**
 * Ddlvalley.me adapter — pulls movie releases from the `/category/movies/`
 * listing. Used as a parallel source to scnsrc so a Cloudflare block on
 * either site doesn't lose us the day's releases.
 * @public
 */
export class DdlvalleySource implements Source {
  /** Persisted identifier of this tracker in the `sources` table. */
  public readonly slug = 'ddlvalley';
  /** First listing page; page 1 has no `page/N/` suffix. */
  public readonly baseUrl = BASE_URL;

  /**
   * @param transport - The `fetch`-compatible function every request goes through, so proxying and retries stay the caller's choice.
   * @param fetcherLabel - Label stored on each snapshot to record which fetch path produced it.
   */
  public constructor(
    private readonly transport: typeof fetch,
    public readonly fetcherLabel: string,
  ) {}

  /**
   * The address of one listing page.
   * @param pageNumber - One-based page index; values below 1 give the first page.
   * @returns The absolute URL of that page.
   */
  public pageUrl(pageNumber: number): string {
    return pageNumber <= 1 ? BASE_URL : `${BASE_URL}page/${pageNumber}/`;
  }

  /**
   * Downloads one listing page. Never throws: failures come back as a `FetchResult` with `ok: false`.
   * @param pageNumber - One-based page index.
   * @returns The page HTML and response details, or the failure.
   */
  public async fetchPage(pageNumber: number): Promise<FetchResult> {
    return new PageRequester().requestPage(
      this.transport,
      this.pageUrl(pageNumber),
    );
  }

  /**
   * Reads every post of a listing page that has both a title link and an IMDb id; posts missing either are skipped because they cannot be matched to a movie.
   * @param html - The listing page HTML.
   * @returns The releases found, in page order.
   */
  public extract(html: string): ExtractedRelease[] {
    return HtmlScan.postChunks(html, POST_RE).flatMap(({ id, chunk }) => {
      const downloadMatch = new DdlvalleyLinks().findDownloadLink(chunk);
      const imdbMatch = IMDB_RE.exec(chunk);
      if (!downloadMatch || !imdbMatch) {
        return [];
      }
      const [url, title] = downloadMatch;
      const imdbId = imdbMatch[1];
      if (imdbId === undefined) {
        return [];
      }

      const dateRaw = DATE_RE.exec(chunk)?.[1]?.trim();
      const author = AUTHOR_RE.exec(chunk)?.[1]?.trim();
      const categories = Array.from(chunk.matchAll(CATEGORY_RE), (match) =>
        match[1]?.trim(),
      ).filter((category): category is string => category !== undefined);
      const imageUrl = IMG_RE.exec(chunk)?.[1];
      const plotRaw = PLOT_RE.exec(chunk)?.[1];
      const excerpt = plotRaw
        ? HtmlScan.stripTags(plotRaw).replaceAll(/\s+/gu, ' ').trim()
        : undefined;

      return [
        {
          externalId: id,
          imdbId,
          title: title.trim(),
          url,
          postedAtRaw: dateRaw,
          postedAt: parseDdlvalleyDate(dateRaw),
          categories: categories.length > 0 ? categories : undefined,
          author,
          imageUrl,
          excerpt,
          postHtml: chunk,
        },
      ];
    });
  }
}
