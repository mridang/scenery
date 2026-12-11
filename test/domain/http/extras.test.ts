import { describe, expect, it } from '@jest/globals';

import { EDGE_LIMITS } from '@/domain/http/extras';

/** A request for `path` on the app's own address. */
const at = (path: string) => new Request(`https://app.test${path}`);

describe('EDGE_LIMITS.classify', () => {
  it('does not count a static file', () => {
    expect(EDGE_LIMITS.classify(at('/_next/static/app.js'))).toBeUndefined();
  });

  it('counts the browser policy reports as reports', () => {
    expect(EDGE_LIMITS.classify(at('/csp/reports'))).toBe('reports');
  });

  it('counts the JSON API as api', () => {
    expect(EDGE_LIMITS.classify(at('/api/domains'))).toBe('api');
  });

  it('counts the cover pictures as cover', () => {
    expect(EDGE_LIMITS.classify(at('/img'))).toBe('cover');
  });

  it('counts the files crawlers read as discovery', () => {
    expect(EDGE_LIMITS.classify(at('/robots.txt'))).toBe('discovery');
  });

  it('counts the health check as discovery', () => {
    expect(EDGE_LIMITS.classify(at('/health'))).toBe('discovery');
  });

  it('counts an ordinary page as site', () => {
    expect(EDGE_LIMITS.classify(at('/magnet/abc'))).toBe('site');
  });
});

describe('EDGE_LIMITS', () => {
  it('counts every counted request by address as well, in the overall bucket', () => {
    expect(EDGE_LIMITS.overallBinding).toBe('RL_ADDRESS');
  });

  it('has no sign-in, so no session cookie', () => {
    expect(EDGE_LIMITS.sessionCookie).toBeUndefined();
  });
});
