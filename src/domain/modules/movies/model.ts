/**
 * @packageDocumentation
 *
 * What the movies module knows: a film is a row keyed by its IMDb id, and a
 * release is one post about it on a source.
 */

/**
 * One release post to record against a film. The shape is source-agnostic: any
 * source's extracted release fits it.
 * @public
 */
export interface ReleaseInput {
  /** The source's own identifier for this post (e.g. WordPress post-id). */
  readonly externalId: string;
  /** IMDb id, including the `tt` prefix. */
  readonly imdbId: string;
  /** Release title as written by the source. */
  readonly title: string;
  /** Permalink to the post on the source's site. */
  readonly url: string;
  /** Raw date string as scraped. */
  readonly postedAtRaw?: string;
  /** ISO-8601 timestamp parsed from {@link postedAtRaw} if possible. */
  readonly postedAt?: string;
  /** Category tags from the post. */
  readonly categories?: readonly string[];
  /** Display name of the author, if exposed. */
  readonly author?: string;
  /** First image URL associated with the post. */
  readonly imageUrl?: string;
  /** Cleaned-up text blurb from the post, if available. */
  readonly excerpt?: string;
  /** The post's HTML chunk verbatim, kept so it can be re-parsed later. */
  readonly postHtml: string;
}
