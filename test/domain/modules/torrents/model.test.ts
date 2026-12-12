/**
 * @packageDocumentation
 *
 * Tests for the torrents module's model: the magnet link rules.
 */

import { describe, expect, it } from '@jest/globals';

import { Magnets } from '@/domain/modules/torrents';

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
