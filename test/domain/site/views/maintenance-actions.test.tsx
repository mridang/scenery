import { afterEach, describe, expect, it, jest } from '@jest/globals';

import {
  MaintenanceActions,
  startPipelineRun,
} from '@/domain/site/views/maintenance-actions';
import { html } from '../../../helpers/render';

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

function stubFetch(res: Response | Error) {
  const spy = jest.fn<typeof fetch>(async () =>
    res instanceof Error ? Promise.reject(res) : Promise.resolve(res),
  );
  globalThis.fetch = spy;
  return spy;
}

describe('startPipelineRun', () => {
  it('POSTs a pipeline_run operation as JSON to /api/operations', async () => {
    const spy = stubFetch(Response.json({}, { status: 201 }));
    expect(await startPipelineRun({ steps: ['enrich'] })).toBeUndefined();
    expect(spy).toHaveBeenCalledWith('/api/operations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"type":"pipeline_run","parameters":{"steps":["enrich"]}}',
    });
  });

  it("answers the problem's detail when refused", async () => {
    stubFetch(
      Response.json({ detail: 'Send the operator token.' }, { status: 401 }),
    );
    expect(await startPipelineRun({})).toBe('Send the operator token.');
  });

  it('falls back to the status when the refusal is not a problem', async () => {
    stubFetch(new Response('boom', { status: 500 }));
    expect(await startPipelineRun({})).toBe('Request failed (500).');
  });

  it('says so when the server cannot be reached', async () => {
    stubFetch(new Error('offline'));
    expect(await startPipelineRun({})).toBe('The server could not be reached.');
  });
});

describe('MaintenanceActions', () => {
  it('offers the three nudges as buttons, not as a form to a route', () => {
    const out = html(<MaintenanceActions />);
    expect(out).toContain('Backfill 10 pages');
    expect(out).toContain('TMDB enrich');
    expect(out).toContain('Scrape page 1');
    expect(out).not.toContain('<form');
    expect(out).not.toContain('/api/cron');
  });
});
