/**
 * @packageDocumentation
 *
 * The web shell of this app: the security headers, the Content Security Policy,
 * the cache rules, the edge limits, `/health`, the standard files and the
 * report endpoint, all set once from this app's values. The Worker hands every
 * request to `APP_SHELL`, which answers what it owns and forwards the rest.
 */

import { EdgeLimiter } from '@/lib/cloudflare';
import { WebShell } from '@/lib/web';
import {
  BACKGROUND_COLOR,
  BRAND_DESCRIPTION,
  BRAND_SHORT_NAME,
  BRAND_URL,
  CRAWLABLE_PATHS,
  MANIFEST_CATEGORIES,
  MANIFEST_DESCRIPTION,
  MANIFEST_EXTRAS,
  MANIFEST_NAME,
  PRIVATE_PATHS,
  SECURITY_CONTACT,
  SECURITY_POLICY_URL,
  SITEMAP_PAGES,
  THEME_COLOR,
} from '@/domain/brand';
import { SITE_NAME } from '@/domain/site';
import { EDGE_LIMITS } from './extras';
import { SECURITY_HEADERS } from './headers';
import {
  CACHED_QUERY_PARAMS,
  CSP_REPORT_PATH,
  EDGE_CACHED_PAGES,
  EDGE_TTL_SECONDS,
  EXTRA_DIRECTIVES,
  EXTRA_IMG_SOURCES,
  OPEN_FILES,
  PAGE_CACHE_RULES,
  PUBLIC_PAGES,
  RARELY_CHANGING,
} from './site';
import type { AssetRule } from '@/lib/web';
import type { EdgeLimitEnv } from '@/lib/cloudflare';

/** What the shell reads from the Worker's environment. */
type ShellEnv = EdgeLimitEnv & {
  readonly ASSETS?: { fetch(request: Request): Promise<Response> };
  readonly DB?: unknown;
  readonly CF_VERSION_METADATA?: { readonly id?: string };
};

/**
 * The static files the Worker serves itself, and the headers each carries. The
 * icons are also loaded by other sites and the browser's install dialog on
 * purpose.
 */
export const APP_ASSET_RULES: readonly AssetRule[] = [
  {
    pattern: '/icons/*',
    cacheControl: 'public, max-age=86400',
    crossOriginResourcePolicy: 'cross-origin',
  },
  { pattern: '/sw.js', cacheControl: 'no-cache' },
];

/** The shell of this app, built once from its values. */
export const APP_SHELL = WebShell.configure<ShellEnv>({
  reportPath: CSP_REPORT_PATH,
  policy: {
    imgSources: EXTRA_IMG_SOURCES,
    extraDirectives: EXTRA_DIRECTIVES,
  },
  headers: {
    headers: SECURITY_HEADERS,
    openFiles: OPEN_FILES,
    publicPages: PUBLIC_PAGES,
  },
  edgeCache: {
    pages: EDGE_CACHED_PAGES,
    queryParams: CACHED_QUERY_PARAMS,
    ttlSeconds: EDGE_TTL_SECONDS,
    sessionCookie: EDGE_LIMITS.sessionCookie,
    siteName: SITE_NAME,
  },
  cacheControl: {
    rules: PAGE_CACHE_RULES,
    rarelyChanging: RARELY_CHANGING,
  },
  files: {
    origin: BRAND_URL,
    robots: { allow: CRAWLABLE_PATHS, disallow: PRIVATE_PATHS },
    sitemap: SITEMAP_PAGES,
    manifest: {
      name: MANIFEST_NAME,
      shortName: BRAND_SHORT_NAME,
      description: MANIFEST_DESCRIPTION || BRAND_DESCRIPTION,
      themeColor: THEME_COLOR,
      backgroundColor: BACKGROUND_COLOR,
      categories: MANIFEST_CATEGORIES,
      extras: MANIFEST_EXTRAS,
    },
    security: { contact: SECURITY_CONTACT, policy: SECURITY_POLICY_URL },
  },
  health: {
    database: (env) => Boolean(env.DB),
  },
  limiter: new EdgeLimiter({ limits: EDGE_LIMITS }),
});

/** The policy, headers and nonces of this app's responses. */
export const APP_SECURITY = APP_SHELL.parts.security;

/** What the edge keeps a copy of, and under what key. */
export const APP_EDGE_CACHE = APP_SHELL.parts.edgeCache;

/** The cache rules of this app's pages. */
export const APP_CACHE_CONTROL = APP_SHELL.parts.cacheControl;

/** Which requests are over their limit. */
export const APP_EDGE_LIMITER = APP_SHELL.parts.limiter!;

/** The standard files the Worker answers itself. */
export const APP_FILES = APP_SHELL.parts.files!;

/** Answers `GET /health`. */
export const APP_HEALTH = APP_SHELL.parts.health!;
