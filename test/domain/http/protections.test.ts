import { describe, expect, it } from '@jest/globals';

import { APP_SHELL } from '@/domain/http/protections';
import { double } from '../../helpers/double';

/** A rate-limit binding that lets every request through. */
const allowed = { limit: async () => ({ success: true }) };

/** The bindings of the Worker, with every rate limit open unless a test closes one. */
const envWith = (overrides: Record<string, unknown> = {}) => ({
  DB: {},
  RL_COVER: allowed,
  RL_API: allowed,
  RL_DISCOVERY: allowed,
  RL_REPORTS: allowed,
  RL_SITE: allowed,
  RL_ADDRESS: allowed,
  ...overrides,
});

/** A flow id as the shell makes it: a UUID. */
const FLOW_ID = /^[0-9a-f-]{36}$/u;

const ctx = double<ExecutionContext>({});

/** The app behind the shell: a page of its own that answers 404 for a path it does not know. */
const app = { fetch: async () => new Response('app page', { status: 404 }) };

const get = async (path: string, init?: RequestInit) =>
  APP_SHELL.handle(
    new Request(`https://app.test${path}`, init),
    envWith(),
    ctx,
    app,
  );

describe('APP_SHELL', () => {
  it('answers /health itself with 200 and the database binding, without the app', async () => {
    const res = await get('/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, db: true });
  });

  it('passes a path it does not own to the app, which answers 404', async () => {
    const res = await get('/no-such-path');
    expect(res.status).toBe(404);
    expect(await res.text()).toBe('app page');
  });

  it('adds the security headers to what the app answers', async () => {
    const res = await get('/no-such-path');
    expect(res.headers.get('x-frame-options')).toBe('DENY');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('strict-transport-security')).toContain(
      'max-age=63072000',
    );
  });

  it('sends a Content-Security-Policy that forbids framing and plugins', async () => {
    const res = await get('/no-such-path');
    const policy = res.headers.get('content-security-policy') ?? '';
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).toContain("object-src 'none'");
  });

  it('gives every response a flow id, and keeps one the caller sent', async () => {
    const fresh = await get('/no-such-path');
    expect(fresh.headers.get('x-flow-id')).toMatch(FLOW_ID);
    const kept = await get('/no-such-path', {
      headers: { 'X-Flow-ID': 'abc-123' },
    });
    expect(kept.headers.get('x-flow-id')).toBe('abc-123');
  });

  it('accepts a browser policy report sent to /csp/reports with 204', async () => {
    const res = await get('/csp/reports', {
      method: 'POST',
      headers: { 'content-type': 'application/reports+json' },
      body: JSON.stringify([
        {
          type: 'csp-violation',
          url: 'https://app.test/',
          body: { effectiveDirective: 'script-src', blockedURL: 'inline' },
        },
      ]),
    });
    expect(res.status).toBe(204);
  });

  it('refuses a page with 429 once its rate limit is spent', async () => {
    const res = await APP_SHELL.handle(
      new Request('https://app.test/no-such-path'),
      envWith({ RL_SITE: { limit: async () => ({ success: false }) } }),
      ctx,
      app,
    );
    expect(res.status).toBe(429);
  });
});
