import { describe, expect, it } from '@jest/globals';

import {
  BROWSER_SECONDS,
  EDGE_SECONDS,
  imageCacheKey,
  imageHeaders,
  isCurrent,
  pictureFrom,
  refuse,
  unavailable,
} from '@/domain/images/responses';

const PHOTO = 'https://photos.example.org/soup.jpg';

describe('imageCacheKey', () => {
  it('depends on the width and the picture, not on who asks', () => {
    expect(imageCacheKey(640, PHOTO).url).toBe(
      `https://images.invalid/640/${encodeURIComponent(PHOTO)}`,
    );
    expect(imageCacheKey(320, PHOTO).url).not.toBe(
      imageCacheKey(640, PHOTO).url,
    );
  });
});

describe('imageHeaders', () => {
  it('lets browsers and shared caches keep a picture for good', () => {
    const headers = imageHeaders('image/webp', '"abc"');
    expect(headers.get('cache-control')).toBe(
      `public, max-age=${BROWSER_SECONDS}, s-maxage=${EDGE_SECONDS}, immutable`,
    );
    expect(BROWSER_SECONDS).toBe(2_592_000);
    expect(EDGE_SECONDS).toBe(604_800);
  });

  it('seals the picture and names its type and validator', () => {
    const headers = imageHeaders('image/webp', '"abc"');
    expect(Object.fromEntries(headers)).toEqual({
      'cache-control': expect.any(String),
      'content-disposition': 'inline',
      'content-security-policy': "default-src 'none'; sandbox",
      'content-type': 'image/webp',
      'cross-origin-resource-policy': 'cross-origin',
      etag: '"abc"',
      'x-content-type-options': 'nosniff',
    });
  });
});

describe('refuse', () => {
  it('is a problem document that nobody keeps', async () => {
    const response = refuse(403, 'No.');
    expect(response.status).toBe(403);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('content-type')).toBe(
      'application/problem+json',
    );
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(await response.json()).toEqual({
      type: '/problems/forbidden',
      title: 'Forbidden',
      status: 403,
      detail: 'No.',
    });
  });

  it('words a 400 as a bad request', async () => {
    const response = refuse(400, 'url: nope.');
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      type: '/problems/bad-request',
    });
  });
});

describe('unavailable', () => {
  it('is an empty 204 that a browser may keep for an hour', async () => {
    const response = unavailable();
    expect(response.status).toBe(204);
    expect(response.headers.get('cache-control')).toBe('public, max-age=3600');
    expect(await response.text()).toBe('');
  });
});

describe('isCurrent', () => {
  it('matches the validator, ignoring a weak marker and a list', () => {
    expect(isCurrent('W/"v1", "other"', '"v1"')).toBe(true);
    expect(isCurrent('*', '"v1"')).toBe(true);
    expect(isCurrent('"v0"', '"v1"')).toBe(false);
    expect(isCurrent(null, '"v1"')).toBe(false);
  });
});

describe('pictureFrom', () => {
  it('reads back a copy this service made', async () => {
    const picture = await pictureFrom(
      new Response('bytes', {
        headers: { 'content-type': 'image/webp', etag: '"v1"' },
      }),
    );
    expect(picture?.type).toBe('image/webp');
    expect(picture?.etag).toBe('"v1"');
    expect(new TextDecoder().decode(picture?.bytes)).toBe('bytes');
  });

  it('gives nothing for a copy without a type or validator', async () => {
    expect(await pictureFrom(new Response('odd'))).toBeUndefined();
  });
});
