/**
 * @packageDocumentation
 *
 * Answering one request for a picture: from the edge cache when it has the
 * picture, otherwise by fetching it (see `proxy.ts`), keeping a copy at the
 * edge, and sending it on. The cache, the Images binding, the "run this later"
 * hook and the app's access rules (`access.ts`) are passed in, so a test can
 * use small fakes. The shape of each answer lives in `responses.ts`.
 *
 * A picture is fully determined by its address and width, so the browser may
 * keep it for a month without asking again and the edge keeps its copy for a
 * week. Every answer carries the same headers, from the edge copy or not. A
 * request that cannot be served gets a problem document (RFC 9457), like the
 * rest of the API, that nobody caches.
 */

import { isPublicWebUrl } from '@/domain/http/public-url';
import { SITE_NAME, SITE_URL } from '@/domain/site';
import { DEFAULT_WIDTH } from '@/domain/images/site';
import { isAllowedHost, snapWidth } from './address';
import { fetchImage } from './proxy';
import {
  etagOf,
  imageCacheKey,
  pictureFrom,
  refuse,
  respond,
  storedCopy,
  unavailable,
} from './responses';
import type { Picture } from './responses';
import type { SafeFetcher } from '@/domain/http/capped-fetch-types';
import type { ImagesLike } from './proxy';

/** The two cache operations the service uses. */
export type ImageCache = Pick<Cache, 'match' | 'put'>;

/** Who may have which picture; the rules differ from app to app. */
export interface ImageAccess {
  /**
   * Asked first, of every request. A refusal is sent as it is; undefined lets
   * the request go on.
   */
  authenticate(request: Request): Promise<Response | undefined>;
  /** Whether `signature` proves this server chose to show the picture at `url`. */
  signatureValid(url: string, signature: string | null): Promise<boolean>;

  /**
   * Whether the caller may have the proxy fetch `url`. Asked only when the
   * edge has no copy, since a copy costs nothing and is a public picture anyway.
   */
  mayFetch(url: string): Promise<boolean>;
}

/** What the service reaches out to. */
export interface ImageServiceDeps {
  /** The edge cache, where the runtime has one. */
  readonly cache?: ImageCache;
  /** The Images binding, where the deployment has one. */
  readonly images?: ImagesLike;
  /** Fetch the picture from its site; the real `fetch` when left out. */
  readonly fetcher?: SafeFetcher;
  /** The app's access rules. */
  readonly access: ImageAccess;
  /** Run work after the response is sent (storing the copy). */
  readonly background: (work: Promise<unknown>) => void;
}

/** The longest address the proxy accepts. */
const MAX_URL_LENGTH = 2048;

/**
 * The response for a request for a picture: `GET /img?url=<address>&w=<width>`
 * (and `&sig=` where the app signs its addresses). The picture (200, or 304
 * when the browser's copy is current), 400 for a missing or non-public
 * address, 403 when the app does not allow it, 404 when its site no longer has
 * it, 413 when it is too large, 415 when it is not a raster image and 502 when
 * its site fails.
 */
export async function serveImage(
  request: Request,
  deps: ImageServiceDeps,
): Promise<Response> {
  const { access, cache, fetcher, images } = deps;
  const early = await access.authenticate(request);
  if (early) {
    return early;
  }
  const params = new URL(request.url).searchParams;
  const url = params.get('url') ?? '';
  if (url.length === 0 || url.length > MAX_URL_LENGTH || !isPublicWebUrl(url)) {
    return refuse(400, 'url: must be a public http(s) image address.');
  }
  if (
    !isAllowedHost(url) ||
    !(await access.signatureValid(url, params.get('sig')))
  ) {
    return refuse(403, 'That image is not available through this site.');
  }
  const width = snapWidth(Number(params.get('w')) || DEFAULT_WIDTH);
  const key = imageCacheKey(width, url);
  const hit = await cache?.match(key);
  const kept = hit ? await pictureFrom(hit) : undefined;
  if (kept) {
    return respond(request, kept);
  }
  if (!(await access.mayFetch(url))) {
    return refuse(403, 'That image is not available to you.');
  }
  const result = await fetchImage(url, width, {
    images,
    fetcher,
    userAgent: `${SITE_NAME.toLowerCase()}/1.0 (+${SITE_URL})`,
  });
  if (!result.ok) {
    return result.status === 400
      ? refuse(result.status, result.reason)
      : unavailable();
  }
  const picture: Picture = {
    bytes: result.bytes,
    type: result.type,
    etag: await etagOf(result.bytes),
  };
  if (cache) {
    deps.background(cache.put(key, storedCopy(picture)));
  }
  return respond(request, picture);
}
