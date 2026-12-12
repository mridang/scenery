/**
 * @packageDocumentation
 *
 * Fetching things from other people's websites, safely. An address that came
 * from outside — a link someone pasted, an image a page points at, an address a
 * client registered — always goes through this one module, which makes three
 * promises:
 *
 *   - it only talks to public web addresses ({@link isPublicWebUrl}), and
 *     checks again at every redirect, so a public site cannot bounce us to a
 *     port, an IP address or an internal name;
 *   - it never holds more than the caller's byte limit, however the other side
 *     behaves (a declared length is believed only as far as it is checked, a
 *     body that runs on is cut off and the connection dropped);
 *   - it only accepts the kind of content the caller asked for, and gives up
 *     after the caller's time limit, the whole exchange included.
 *
 * It introduces itself with one honest `User-Agent` that says who to contact.
 */

import { isPublicWebUrl } from '@/domain/http/public-url';
import { parseUrl } from '@/utils/url';
import type {
  CappedFetchOptions,
  CappedFetchResult,
  FetchFailure,
  SafeFetcher,
} from '@/domain/http/capped-fetch-types';

/**
 * Who we say we are when the caller names nobody. A caller passes its own
 * `userAgent` (its site name and a contact address) so an operator who sees us
 * in their logs can find out what we are; this is only the fallback.
 */
const DEFAULT_USER_AGENT = 'safe-fetch';

/** How many separate pieces a body may arrive in (a body dribbled byte by byte is turned away). */
const MAX_CHUNKS = 4096;

/** The statuses that point somewhere else. */
const REDIRECTS: ReadonlySet<number> = new Set([301, 302, 303, 307, 308]);

/** A refusal. */
function refuse(failure: FetchFailure): CappedFetchResult {
  return { ok: false, ...failure };
}

/** Drop a response we are not going to read, so the connection can be reused or closed. */
async function discard(response: Response): Promise<void> {
  await response.body?.cancel().catch(() => undefined);
}

/** The media type of a response: lowercase, without parameters, empty when absent. */
function mediaTypeOf(response: Response): string {
  const [essence = ''] = (response.headers.get('content-type') ?? '').split(
    ';',
  );
  return essence.trim().toLowerCase();
}

/** What reading a body gave. */
interface Drained {
  readonly chunks: readonly Uint8Array[];
  readonly truncated: boolean;
}

/**
 * Read pieces until the body ends or `remaining` bytes are used up. On running
 * over, the connection is dropped (the reader cancelled) and what fits is kept
 * when `overflow` is `truncate`.
 */
async function drain(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  remaining: number,
  overflow: 'reject' | 'truncate',
  chunks: readonly Uint8Array[] = [],
): Promise<Drained> {
  const { done, value } = await reader.read();
  if (done) {
    return { chunks, truncated: false };
  }
  if (value.byteLength > remaining || chunks.length >= MAX_CHUNKS) {
    await reader.cancel().catch(() => undefined);
    return {
      chunks:
        overflow === 'truncate'
          ? [...chunks, value.subarray(0, Math.max(0, remaining))]
          : chunks,
      truncated: true,
    };
  }
  return drain(reader, remaining - value.byteLength, overflow, [
    ...chunks,
    value,
  ]);
}

/** Whether the site says, before sending the body, that it is longer than `maxBytes`. */
function declaredTooLarge(response: Response, maxBytes: number): boolean {
  const declared = response.headers.get('content-length');
  return declared !== null && Number(declared) > maxBytes;
}

/**
 * Whether a piece of a body sits in an ordinary `ArrayBuffer` (it always does:
 * the network never hands out shared memory). Lets the pieces be handed to
 * `Blob`, which only takes those, without copying them.
 */
function isPlainBytes(chunk: Uint8Array): chunk is Uint8Array<ArrayBuffer> {
  return chunk.buffer instanceof ArrayBuffer;
}

/** Everything one fetch needs, so the walk over redirects passes it along as one value. */
interface Plan {
  readonly options: CappedFetchOptions;
  readonly signal: AbortSignal;
}

/** Fetch one address, following redirects (checking each) while hops remain. */
async function fetchHop(
  url: string,
  plan: Plan,
  hopsLeft: number,
): Promise<CappedFetchResult> {
  const { options, signal } = plan;
  if (!isPublicWebUrl(url)) {
    return refuse({ reason: 'blocked' });
  }
  const fetcher: SafeFetcher =
    options.fetcher ?? (async (target, init) => fetch(target, init));
  const response = await fetcher(url, {
    method: options.method ?? 'GET',
    headers: {
      ...options.headers,
      Accept: options.accept,
      'User-Agent': options.userAgent ?? DEFAULT_USER_AGENT,
    },
    body: options.body,
    redirect: 'manual',
    signal,
    cf: options.edgeCache,
  });

  if (REDIRECTS.has(response.status)) {
    await discard(response);
    const next = parseUrl(response.headers.get('location') ?? '', url);
    if (!next) {
      return refuse({ reason: 'redirects' });
    }
    return hopsLeft > 0
      ? fetchHop(next.href, plan, hopsLeft - 1)
      : refuse({ reason: 'redirects' });
  }
  if (!response.ok) {
    await discard(response);
    return refuse({ reason: 'status', status: response.status });
  }
  const type = mediaTypeOf(response);
  if (!options.acceptsType(type)) {
    await discard(response);
    return refuse({ reason: 'type' });
  }
  const overflow = options.overflow ?? 'reject';
  if (overflow === 'reject' && declaredTooLarge(response, options.maxBytes)) {
    await discard(response);
    return refuse({ reason: 'too-large' });
  }
  const { chunks, truncated } = response.body
    ? await drain(response.body.getReader(), options.maxBytes, overflow)
    : { chunks: [], truncated: false };
  if (truncated && overflow === 'reject') {
    return refuse({ reason: 'too-large' });
  }
  return {
    ok: true,
    bytes: await new Blob(chunks.filter(isPlainBytes)).arrayBuffer(),
    type,
    url,
    truncated,
  };
}

/**
 * Fetch a public web address and read at most `maxBytes` of what it sends.
 * Never throws: every way it can go wrong is a {@link FetchFailure}, so the
 * caller decides what a failure means for it.
 */
export async function fetchCapped(
  url: string,
  options: CappedFetchOptions,
): Promise<CappedFetchResult> {
  const signal = AbortSignal.timeout(options.timeoutMs);
  try {
    return await fetchHop(url, { options, signal }, options.maxRedirects ?? 3);
  } catch {
    return refuse({ reason: signal.aborted ? 'timeout' : 'unreachable' });
  }
}
