/**
 * @packageDocumentation
 *
 * Tests for the live tracker list and its fallback.
 */

import { beforeEach, describe, expect, it } from '@jest/globals';

import { FALLBACK_TRACKERS, TrackerList } from '@/domain/adapters/torrents';

describe('bestTrackers', () => {
  beforeEach(() => new TrackerList().resetTrackerCache());

  const ok =
    (body: string): typeof fetch =>
    async () =>
      new Response(body, { status: 200 });

  it('parses non-empty lines from the fetched list', async () => {
    const transport = ok('udp://a\n\n  udp://b  \nudp://c\n');
    const trackers = await new TrackerList().bestTrackers(transport);
    expect(trackers).toEqual(['udp://a', 'udp://b', 'udp://c']);
  });

  it('falls back when the request errors', async () => {
    const transport = (async () => {
      throw new Error('network');
    }) as typeof fetch;
    expect(await new TrackerList().bestTrackers(transport)).toEqual(
      FALLBACK_TRACKERS,
    );
  });

  it('falls back on a non-200 response', async () => {
    const transport = (async () =>
      new Response('', { status: 503 })) as typeof fetch;
    expect(await new TrackerList().bestTrackers(transport)).toEqual(
      FALLBACK_TRACKERS,
    );
  });
});
