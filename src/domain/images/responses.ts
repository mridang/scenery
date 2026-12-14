/**
 * @packageDocumentation
 *
 * How the image service answers: the cache key a picture is kept under, the
 * headers every picture carries, the 200 or 304 answer for a request, the copy
 * the edge keeps, and the refusals and empty answers for a picture that cannot
 * be had. Kept apart from `service.ts` so the decisions about what goes out on
 * the wire can be read and tested on their own, without the fetch and the
 * access rules around them.
 */

import { ApiError } from '@/lib/api';

const START_W_SLASH = /^W\//u;

/** How long a browser keeps a picture without asking again, in seconds (30 days). */
export const BROWSER_SECONDS = 30 * 24 * 60 * 60;

/** How long the edge keeps its copy, in seconds (7 days). */
export const EDGE_SECONDS = 7 * 24 * 60 * 60;

/**
 * A picture's bytes and what is known about them. It is what the service
 * fetches or reads back from the cache, and what {@link respond} turns into a
 * response.
 */
export interface Picture {
  /** The picture's bytes, as the other site sent them after scaling. */
  readonly bytes: ArrayBuffer;
  /** The picture's media type, for example `image/webp`. */
  readonly type: string;
  /** The validator of the bytes, quoted. */
  readonly etag: string;
}

/**
 * The key a picture is kept under. It is the width and the address only, so
 * every request for the same picture at the same width shares one copy, and
 * the key is a synthetic address that no real request ever uses.
 */
export function imageCacheKey(width: number, url: string): Request {
  return new Request(
    `https://images.invalid/${width}/${encodeURIComponent(url)}`,
  );
}

/**
 * A refusal: a problem document (RFC 9457) that no cache keeps. It carries
 * `nosniff` because the body is text a browser must not reinterpret.
 */
export function refuse(status: 400 | 403, message: string): Response {
  const refusal =
    status === 400
      ? ApiError.badRequest(message).toResponse()
      : ApiError.forbidden(message).toResponse();
  refusal.headers.set('X-Content-Type-Options', 'nosniff');
  return refusal;
}

/**
 * What a page gets for a picture the other site cannot give us (gone,
 * refusing, not a picture, too large): nothing, with a status that is not an
 * error, so the page shows its own fallback without the browser logging a
 * failed request. Kept for an hour so a dead picture is not asked for again
 * on every page.
 */
export function unavailable(): Response {
  return new Response(null, {
    status: 204,
    headers: {
      'Cache-Control': 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

/**
 * The headers every picture we send carries. The browser and shared caches
 * may keep it for good, because its address and width fix its bytes, and the
 * CSP and sandbox stop an SVG or any other document from running if it is
 * opened directly.
 */
export function imageHeaders(type: string, etag: string): Headers {
  return new Headers({
    'Content-Type': type,
    ETag: etag,
    'Cache-Control': `public, max-age=${BROWSER_SECONDS}, s-maxage=${EDGE_SECONDS}, immutable`,
    'Content-Disposition': 'inline',
    'Content-Security-Policy': "default-src 'none'; sandbox",
    'X-Content-Type-Options': 'nosniff',
    'Cross-Origin-Resource-Policy': 'cross-origin',
  });
}

/**
 * The first 16 bytes of the SHA-256 of `bytes` as a quoted entity tag. A
 * short digest is enough to tell two versions of one picture apart, and it
 * keeps the header small.
 */
export async function etagOf(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const hex = [...new Uint8Array(digest)]
    .slice(0, 16)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
  return `"${hex}"`;
}

/**
 * Whether an `If-None-Match` header names `etag` (or everything). A weak
 * validator (`W/`) is compared as if it were strong, since the bytes are the
 * same either way.
 */
export function isCurrent(ifNoneMatch: string | null, etag: string): boolean {
  return (
    ifNoneMatch
      ?.split(',')
      .map((tag) => tag.trim().replace(START_W_SLASH, ''))
      .some((tag) => tag === '*' || tag === etag) ?? false
  );
}

/**
 * The answer to a request for a picture: the picture (200), or 304 with the
 * same headers and no body when the browser's copy is current.
 */
export function respond(request: Request, picture: Picture): Response {
  const headers = imageHeaders(picture.type, picture.etag);
  return isCurrent(request.headers.get('if-none-match'), picture.etag)
    ? new Response(null, { status: 304, headers })
    : new Response(picture.bytes, { status: 200, headers });
}

/**
 * What the edge keeps: the bytes with their type, validator and the edge's
 * own time to live. The browser lifetime is set on the way out, not stored.
 */
export function storedCopy(picture: Picture): Response {
  return new Response(picture.bytes, {
    headers: {
      'Content-Type': picture.type,
      ETag: picture.etag,
      'Cache-Control': `public, max-age=${EDGE_SECONDS}`,
    },
  });
}

/**
 * The picture held in a stored copy, or undefined when the copy is not one
 * this service made (no type or no validator), so the caller fetches afresh.
 */
export async function pictureFrom(
  copy: Response,
): Promise<Picture | undefined> {
  const type = copy.headers.get('content-type');
  const etag = copy.headers.get('etag');
  return type && etag
    ? { bytes: await copy.arrayBuffer(), type, etag }
    : undefined;
}
