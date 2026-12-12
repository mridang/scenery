/**
 * @packageDocumentation
 *
 * Tests for the shared HTML scanners behind the source providers.
 */

import { describe, expect, it } from '@jest/globals';

import { HtmlScan } from '@/domain/adapters/sources/providers/html-scan';

describe('HtmlScan.skipWhitespace', () => {
  it('returns the index just past a whitespace run', () => {
    expect(HtmlScan.skipWhitespace('a  \n b', 1)).toBe(5);
  });

  it('returns the start index when no whitespace is there', () => {
    expect(HtmlScan.skipWhitespace('abc', 1)).toBe(1);
  });
});

describe('HtmlScan.hrefAfter', () => {
  it('reads the href of an anchor and where its quote closes', () => {
    expect(HtmlScan.hrefAfter('<a href="/x">', 0, '<a')).toEqual({
      href: '/x',
      end: 12,
    });
  });

  it('accepts whitespace between the opening text and href', () => {
    expect(HtmlScan.hrefAfter('<a  href="/y">', 0, '<a')?.href).toBe('/y');
  });

  it('refuses an anchor with no whitespace before href', () => {
    expect(HtmlScan.hrefAfter('<ahref="/z">', 0, '<a')).toBeUndefined();
  });

  it('refuses an empty href', () => {
    expect(HtmlScan.hrefAfter('<a href="">', 0, '<a')).toBeUndefined();
  });
});

describe('HtmlScan.quotedValue', () => {
  it('reads the text up to the next quote after the prefix', () => {
    expect(
      HtmlScan.quotedValue('title="Goto Movie 1080p"', 0, 'title="Goto'),
    ).toEqual({ value: 'Movie 1080p', end: 24 });
  });

  it('takes the last space as the value when only spaces precede the quote', () => {
    expect(HtmlScan.quotedValue('title="Goto  "', 0, 'title="Goto')).toEqual({
      value: ' ',
      end: 14,
    });
  });

  it('refuses a prefix that is not followed by whitespace', () => {
    expect(
      HtmlScan.quotedValue('title="Gotox"', 0, 'title="Goto'),
    ).toBeUndefined();
  });
});

describe('HtmlScan.prefixesInTag', () => {
  it('lists every occurrence inside the tag, last one first', () => {
    expect(HtmlScan.prefixesInTag('<a t t>', 1, 't')).toEqual([5, 3]);
  });

  it('ignores occurrences after the tag closes', () => {
    expect(HtmlScan.prefixesInTag('<a x>t', 1, 't')).toEqual([]);
  });
});

describe('HtmlScan.titleInTag', () => {
  it('returns the first valid attribute in the tag', () => {
    expect(
      HtmlScan.titleInTag('<a title="Download Film" x>', 2, 'title="Download'),
    ).toEqual({ value: 'Film', end: 24 });
  });

  it('returns undefined when the tag has no valid attribute', () => {
    expect(
      HtmlScan.titleInTag('<a title="Other">', 2, 'title="Download'),
    ).toBeUndefined();
  });
});

describe('HtmlScan.stripTags', () => {
  it('removes every tag and keeps the text between them', () => {
    expect(HtmlScan.stripTags('x <b>y</b> <i>z</i>')).toBe('x y z');
  });

  it('keeps a bare less-than sign that has no closing greater-than', () => {
    expect(HtmlScan.stripTags('a < b')).toBe('a < b');
  });

  it('keeps an empty pair of angle brackets, which the regex never matches', () => {
    expect(HtmlScan.stripTags('a<>b')).toBe('a<>b');
  });
});

describe('HtmlScan.postChunks', () => {
  const marker = /class="post" id="post-(\d+)"/gu;

  it('splits the page into posts that run to the next marker', () => {
    expect(
      HtmlScan.postChunks(
        '<div class="post" id="post-1">A</div><div class="post" id="post-2">B</div>',
        marker,
      ),
    ).toEqual([
      { id: '1', chunk: 'class="post" id="post-1">A</div><div ' },
      { id: '2', chunk: 'class="post" id="post-2">B</div>' },
    ]);
  });

  it('returns no posts when the page has no marker', () => {
    expect(HtmlScan.postChunks('<p>none</p>', marker)).toEqual([]);
  });
});

describe('HtmlScan.toIsoDate', () => {
  it('formats a parseable date as ISO 8601', () => {
    expect(HtmlScan.toIsoDate('Jun 5 2026')).toBe(
      new Date('Jun 5 2026').toISOString(),
    );
  });

  it('returns undefined for text the parser rejects', () => {
    expect(HtmlScan.toIsoDate('not a date')).toBeUndefined();
  });
});
