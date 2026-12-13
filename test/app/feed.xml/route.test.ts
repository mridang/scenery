import { beforeAll, describe, expect, it } from '@jest/globals';
import { NextRequest } from 'next/server';
import { databaseFrom } from '@/domain/db/client';
import { MovieRepository } from '@/domain/modules/movies';
import { FeedController } from '@/app/feed.xml/_controller';

import { APP_MIGRATIONS } from '../../helpers/db/migrations';
import { sqliteD1 } from '../../helpers/db/sqlite-d1';

let d1: D1Database;

/** Keeps the feed hermetic: the tracker fetch answers 500, so the static tracker list is used. */
const offlineTransport: typeof fetch = async () =>
  new Response('', { status: 500 });

beforeAll(() => {
  d1 = sqliteD1(...APP_MIGRATIONS).d1;
});

function req(url: string): NextRequest {
  return new NextRequest(url);
}

/** The feed controller reading the seeded database, with the offline tracker fetch. */
async function get(url: string): Promise<Response> {
  return new FeedController({
    db: databaseFrom(d1),
    transport: offlineTransport,
  }).handle(req(url));
}

describe('GET /feed.xml', () => {
  // Runs first against the freshly-migrated, empty database.
  it('returns a valid (item-less) RSS document when the catalog is empty', async () => {
    const res = await get('https://x/feed.xml?sort=date');
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe(
      'application/rss+xml; charset=utf-8',
    );
    const body = await res.text();
    expect(body).toContain('<rss');
    expect(body).toContain('<channel>');
    expect(body).not.toContain('<item>');
  });

  it('emits at least one <item> once a movie + release are seeded', async () => {
    const src = await d1
      .prepare("SELECT id FROM sources WHERE slug = 'scnsrc'")
      .first<{ id: number }>();
    if (src === null) {
      throw new Error('the scnsrc source is not seeded');
    }

    const repo = new MovieRepository(databaseFrom(d1));
    await repo.upsertRelease(
      src.id,
      {
        externalId: '1001',
        imdbId: 'tt1375666',
        title: 'Inception 2010 1080p',
        url: 'https://example.test/inception',
        postedAt: '2026-06-01T00:00:00.000Z',
        postHtml: '<div>Inception</div>',
      },
      new Date().toISOString(),
    );

    // lang=all skips the original_language filter so a release without a
    // TMDB row (NULL language) still surfaces in the feed.
    const res = await get('https://x/feed.xml?sort=date&lang=all');
    expect(res.status).toBe(200);
    const body = await res.text();
    expect(body).toContain('<rss');
    expect(body).toContain('<channel>');
    expect(body).toContain('<item>');
    // With no TMDB row the item title falls back to the release title.
    expect(body).toContain('Inception 2010 1080p');
    expect(body).toContain('tt1375666');
  });
});
