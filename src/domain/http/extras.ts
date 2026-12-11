/**
 * @packageDocumentation
 *
 * What this app adds to the shared edge limiter: which requests count against
 * which rate limit. Every app has the generic classes (pages, the API, pictures,
 * discovery files, reports), and this app has no sign-in, so there are no
 * session cookies and no extra classes.
 */

import { GenericRequestClasses } from '@/lib/cloudflare';
import type { EdgeLimits } from '@/lib/cloudflare';
import { CSP_REPORT_PATH, DISCOVERY_PATHS, STATIC_PREFIXES } from './site';

/** The edge limits of this app, read by the edge limiter in `protections.ts`. */
export const EDGE_LIMITS: EdgeLimits = new GenericRequestClasses({
  staticPrefixes: STATIC_PREFIXES,
  discoveryPaths: DISCOVERY_PATHS,
  reportPath: CSP_REPORT_PATH,
}).limits(undefined);
