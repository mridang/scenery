/**
 * @packageDocumentation
 *
 * The check that decides whether an address may be fetched at all. It looks at
 * the address alone, without asking the network: scheme, port, credentials,
 * length and the shape of the hostname. The fetcher in `safe-fetch.ts` runs it
 * before every request and again at every redirect, so a public address that
 * redirects to a private one is refused on the hop that reaches it.
 */

import { parseUrl } from '@/utils/url';

/** Matches the trailing dot of a fully qualified hostname, which names the same host without it. */
const TRAILING_DOT = /\.$/u;

/** Matches a hostname made only of digits and dots, which is an IPv4 address once the parser has normalised it. */
const IP_LITERAL = /^[\d.]+$/u;

/** The longest address we will follow; real links are far shorter. */
const MAX_URL_LENGTH = 2048;

/** Name endings that are not on the public web (private networks, reserved names). */
const NOT_PUBLIC =
  /\.(local|localhost|localdomain|internal|intranet|private|lan|home|corp|test|invalid|example|arpa)$/u;

/**
 * Whether an address is a public web address we are willing to fetch: http or
 * https on the usual ports, with a real hostname. Not an IP address (of any
 * kind), not `localhost`, not an internal or reserved name, no login in the
 * address. This keeps the fetcher from being aimed at anything inside a
 * network.
 */
export function isPublicWebUrl(value: string): boolean {
  if (value.length > MAX_URL_LENGTH) {
    return false;
  }
  const url = parseUrl(value);
  if (!url) {
    return false;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return false;
  }
  if (url.port && url.port !== '80' && url.port !== '443') {
    return false;
  }
  if (url.username || url.password) {
    return false;
  }
  // `localhost.` is the same host as `localhost`.
  const host = url.hostname.toLowerCase().replace(TRAILING_DOT, '');
  return !(
    !host.includes('.') ||
    host.startsWith('[') ||
    IP_LITERAL.test(host) ||
    NOT_PUBLIC.test(host)
  );
}
