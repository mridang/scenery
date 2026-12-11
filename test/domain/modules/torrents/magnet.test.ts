import { beforeEach, describe, expect, it } from '@jest/globals';

import {
  TrackerList,
  Magnets,
  FALLBACK_TRACKERS,
} from '@/domain/modules/torrents/magnet';

describe('isValidInfoHash', () => {
  it('accepts 40-char hex (v1) hashes', () => {
    expect(new Magnets().isValidInfoHash('0'.repeat(40))).toBe(true);
    expect(
      new Magnets().isValidInfoHash('abcdef0123456789ABCDEF0123456789abcdef01'),
    ).toBe(true);
  });
  it('accepts 32-char base32 hashes', () => {
    expect(new Magnets().isValidInfoHash('A'.repeat(32))).toBe(true);
  });
  it('rejects wrong length or bad characters', () => {
    expect(new Magnets().isValidInfoHash('xyz')).toBe(false);
    expect(new Magnets().isValidInfoHash('0'.repeat(39))).toBe(false);
    expect(new Magnets().isValidInfoHash('g'.repeat(40))).toBe(false); // g not hex/base32
    expect(new Magnets().isValidInfoHash('../etc/passwd')).toBe(false);
  });
});

describe('buildMagnet', () => {
  const hash = '0'.repeat(40);
  it('includes xt, encoded dn and each tracker', () => {
    const m = new Magnets().buildMagnet(hash, 'My Movie (2026)', [
      'udp://t1',
      'udp://t2',
    ]);
    expect(m).toContain(`xt=urn:btih:${hash}`);
    expect(m).toContain('dn=My%20Movie%20(2026)');
    expect(m).toContain('tr=udp%3A%2F%2Ft1');
    expect(m).toContain('tr=udp%3A%2F%2Ft2');
  });
  it('omits dn when name is null or empty', () => {
    expect(new Magnets().buildMagnet(hash, null, [])).toBe(
      `magnet:?xt=urn:btih:${hash}`,
    );
    expect(new Magnets().buildMagnet(hash, '', [])).toBe(
      `magnet:?xt=urn:btih:${hash}`,
    );
  });
});

describe('magnetPath', () => {
  it('points at the resolver endpoint with an encoded name', () => {
    expect(new Magnets().magnetPath('abc', 'A & B')).toBe(
      '/magnet/abc?dn=A%20%26%20B',
    );
  });
  it('omits the query when there is no name', () => {
    expect(new Magnets().magnetPath('abc', null)).toBe('/magnet/abc');
  });
});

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
