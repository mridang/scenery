/**
 * @packageDocumentation
 *
 * The types a caller uses to ask for a capped fetch and to read its answer:
 * the options, the fetch function that a test can replace, and the result or
 * the reason there is none. Only types live here, so importing them costs
 * nothing at run time; the behaviour is in `safe-fetch.ts`.
 */

/** Cloudflare's hint to keep the fetched original at the edge (ignored by other runtimes). */
export type EdgeCacheHint = {
  readonly cacheEverything: boolean;
  readonly cacheTtl: number;
};

/** Request options plus Cloudflare's `cf` extension, which other runtimes ignore. */
export type SafeRequestInit = RequestInit & {
  readonly cf?: EdgeCacheHint;
};

/** The fetch function, narrowed to what this module needs, so tests can fake it. */
export type SafeFetcher = (
  url: string,
  init: SafeRequestInit,
) => Promise<Response>;

/** How to fetch: the limits, and what is acceptable. */
export interface CappedFetchOptions {
  /** The most body bytes to read. */
  readonly maxBytes: number;
  /** Give up after this long, counting every redirect and the body. */
  readonly timeoutMs: number;
  /** The `Accept` header to send. */
  readonly accept: string;

  /**
   * Whether a response with this media type (lowercase, parameters removed, an
   * empty string when the site did not say) is wanted. Anything else is refused
   * before its body is read.
   */
  readonly acceptsType: (mediaType: string) => boolean;
  /** How many redirects to follow (default 3). */
  readonly maxRedirects?: number;

  /**
   * What to do with a body longer than `maxBytes`: refuse it (the default), or
   * keep its first `maxBytes` bytes. Truncating suits a page whose useful part
   * comes early; a photo cut short is useless.
   */
  readonly overflow?: 'reject' | 'truncate';
  /** Keep the original at the edge (Cloudflare only). */
  readonly edgeCache?: EdgeCacheHint;
  /** How to introduce ourselves to the site; a neutral default when left out. */
  readonly userAgent?: string;
  /** The function that fetches; the real `fetch` when left out. */
  readonly fetcher?: SafeFetcher;
  /** The method to send (`GET` when left out). */
  readonly method?: string;
  /** Extra request headers (a webhook's signature, a push's encoding). */
  readonly headers?: Readonly<Record<string, string>>;
  /** The request body, for a `POST`. */
  readonly body?: BodyInit;
}

/** Why a fetch gave nothing. */
export type FetchFailure =
  | { readonly reason: 'blocked' }
  | { readonly reason: 'unreachable' }
  | { readonly reason: 'timeout' }
  | { readonly reason: 'redirects' }
  | { readonly reason: 'type' }
  | { readonly reason: 'too-large' }
  | { readonly reason: 'status'; readonly status: number };

/** What a capped fetch came to: the body, or why there is none. */
export type CappedFetchResult =
  | {
      readonly ok: true;
      /** The body, at most `maxBytes` long. */
      readonly bytes: ArrayBuffer;
      /** The media type the site declared (lowercase, no parameters). */
      readonly type: string;
      /** The address finally fetched, after any redirects. */
      readonly url: string;
      /** Whether the body was longer than `maxBytes` and was cut off. */
      readonly truncated: boolean;
    }
  | ({ readonly ok: false } & FetchFailure);
