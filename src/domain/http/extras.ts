/**
 * @packageDocumentation
 *
 * What this app adds to the shared edge limiter: which requests count against
 * which rate limit. Every app has the generic classes (pages, the API, pictures,
 * discovery files, reports), and this app has no sign-in, so there are no
 * session cookies and no extra classes.
 */

import { GenericRequestClasses } from '@/lib/cloudflare';
import {
  CSP_REPORT_PATH,
  DISCOVERY_PATHS,
  STATIC_PREFIXES,
  OWNER_COOKIE,
} from './site';
import type { ClassSpec, EdgeLimits, GenericClass } from '@/lib/cloudflare';

/**
 * The bindings of the classes every app counts (pages, the API, pictures,
 * discovery files, browser reports), with their limits in `wrangler.jsonc`.
 */
const GENERIC: Readonly<Record<GenericClass, ClassSpec>> = {
  cover: {
    binding: 'RL_COVER',
    counted: 'person',
    periodSeconds: 60,
    style: 'problem',
  },
  api: {
    binding: 'RL_API',
    counted: 'person',
    periodSeconds: 60,
    style: 'problem',
  },
  discovery: {
    binding: 'RL_DISCOVERY',
    counted: 'address',
    periodSeconds: 60,
    style: 'text',
  },
  reports: {
    binding: 'RL_REPORTS',
    counted: 'address',
    periodSeconds: 60,
    style: 'text',
  },
  site: {
    binding: 'RL_SITE',
    counted: 'address',
    periodSeconds: 60,
    style: 'text',
  },
};

/** The edge limits of this app, read by the edge limiter in `protections.ts`. */
export const EDGE_LIMITS: EdgeLimits = {
  ...new GenericRequestClasses({
    staticPrefixes: STATIC_PREFIXES,
    discoveryPaths: DISCOVERY_PATHS,
    reportPath: CSP_REPORT_PATH,
    apiPrefixes: ['/api/'],
    coverPaths: new Set(['/img']),
    classes: GENERIC,
  }).limits(OWNER_COOKIE),
  overallBinding: 'RL_ADDRESS',
};
