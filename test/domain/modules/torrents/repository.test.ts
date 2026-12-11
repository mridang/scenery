import { beforeEach, describe, expect, it } from '@jest/globals';
import { databaseFrom } from '@/domain/db/client';

import { MovieRepository } from '@/domain/modules/movies';
import { SourcesRepository } from '@/domain/modules/sources';
import { TorrentRepository } from '@/domain/modules/torrents';
import { APP_MIGRATIONS } from '../../../helpers/db/migrations';
import { sqliteD1 } from '../../../helpers/db/sqlite-d1';
import type { Database } from '@/domain/db/client';
import type { ResolvedLookup } from '@/domain/modules/torrents';

/**
 * Tests for the torrent repository: persist and totalStored. Seeds via
 * MovieRepository so the releases/movies joins are realistic; lookup rows
 * go in through the repository or raw SQL.
 */
let d1: D1Database;
let db: Database;

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const old = (): string => new Date(Date.now() - 3 * ONE_DAY_MS).toISOString(); // >24h ago
const recent = (): string =>
  new Date(Date.now() - 60 * 60 * 1000).toISOString(); // 1h ago

beforeEach(async () => {
  const built = sqliteD1(...APP_MIGRATIONS);
  d1 = built.d1;
  db = databaseFrom(d1);
});

/** Seed a movie + release for the seeded `scnsrc` source with a posted_at. */
async function seedRelease(
  extension: string,
  imdb: string,
  postedAt: string,
): Promise<void> {
  const sourceId = (await new SourcesRepository(db).findSource('scnsrc'))!.id;
  await new MovieRepository(db).upsertRelease(
    sourceId,
    {
      externalId: extension,
      imdbId: imdb,
      title: `Release ${extension}`,
      url: `https://example.test/${extension}`,
      postHtml: '<p>body</p>',
      postedAt,
    },
    postedAt,
  );
}

/** Insert a torrent_lookups row directly with a chosen status. */
async function seedLookup(imdb: string, status: string): Promise<void> {
  await d1
    .prepare(
      `INSERT INTO torrent_lookups
         (imdb_id, status, searched_at, attempt_count, result_count)
       VALUES (?, ?, ?, 1, 0)`,
    )
    .bind(imdb, status, new Date().toISOString())
    .run();
}

describe('TorrentRepository.persist + totalStored (SQLite-backed D1)', () => {
  it('stores torrents and writes a lookup row on success', async () => {
    await seedRelease('p-1', 'tt7000001', old());
    const repo = new TorrentRepository(db);

    const resolved: ResolvedLookup = {
      provider: 'apibay',
      attempted: [{ provider: 'apibay', status: 'success' }],
      result: {
        status: 'success',
        rawResponse: '[]',
        torrents: [
          {
            infoHash: 'abc123',
            title: 'Movie.2026.1080p.WEB-DL',
            rawTitle: 'Movie.2026.1080p.WEB-DL',
            source: 'ThePirateBay',
            seeders: 42,
            sizeBytes: 8_000_000_000,
            quality: '1080p',
            isHdr: false,
            isRemux: false,
          },
        ],
      },
    };

    await repo.persist('tt7000001', resolved);

    expect(await repo.totalStored()).toBe(1);

    const lookup = await d1
      .prepare(
        `SELECT status, result_count, provider FROM torrent_lookups WHERE imdb_id = ?`,
      )
      .bind('tt7000001')
      .first<{ status: string; result_count: number; provider: string }>();
    expect(lookup?.status).toBe('success');
    expect(lookup?.result_count).toBe(1);
    expect(lookup?.provider).toBe('apibay');
  });

  it('writes only a lookup row (no torrents) on an empty result', async () => {
    await seedRelease('p-2', 'tt7000002', old());
    const repo = new TorrentRepository(db);

    await repo.persist('tt7000002', {
      provider: 'apibay',
      attempted: [{ provider: 'apibay', status: 'empty' }],
      result: { status: 'empty', rawResponse: '[]', torrents: [] },
    });

    expect(await repo.totalStored()).toBe(0);
    const n = await d1
      .prepare(`SELECT COUNT(*) AS n FROM torrent_lookups WHERE imdb_id = ?`)
      .bind('tt7000002')
      .first<{ n: number }>();
    expect(n?.n).toBe(1);
  });
});
