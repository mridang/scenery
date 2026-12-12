/**
 * @packageDocumentation
 *
 * Tests for TorrentsService against a real database and fake providers.
 */

import { beforeEach, describe, expect, it } from '@jest/globals';

import { databaseFrom } from '@/domain/db/client';
import { TorrentRepository, TorrentsService } from '@/domain/modules/torrents';
import { APP_MIGRATIONS } from '../../../helpers/db/migrations';
import { sqliteD1 } from '../../../helpers/db/sqlite-d1';
import type {
  LookupResult,
  TorrentProvider,
  TorrentProviderName,
} from '@/domain/modules/torrents';
import type { DatabaseSync } from 'node:sqlite';

const AT_LEAST_ONE_ERROR = /at least one/u;

let raw: DatabaseSync;
let torrents: TorrentsService;

beforeEach(() => {
  const built = sqliteD1(...APP_MIGRATIONS);
  raw = built.raw;
  for (const id of ['tt1', 'tt2']) {
    raw.exec(
      `INSERT INTO movies (imdb_id, first_seen_at, last_seen_at) VALUES ('${id}', 'x', 'x')`,
    );
  }
  torrents = new TorrentsService(new TorrentRepository(databaseFrom(built.d1)));
});

/** A provider that answers every film the same way. */
const provider = (result: LookupResult): TorrentProvider => ({
  name: 'apibay',
  search: async () => result,
});

const FOUND: LookupResult = {
  status: 'success',
  rawResponse: '[]',
  torrents: [
    {
      infoHash: 'abc123',
      title: 'Movie.2026.1080p',
      rawTitle: 'Movie.2026.1080p',
      source: 'TPB',
      seeders: 5,
      sizeBytes: 4_000_000_000,
      quality: '1080p',
      isHdr: false,
      isRemux: false,
    },
  ],
};
const EMPTY: LookupResult = {
  status: 'empty',
  rawResponse: '[]',
  torrents: [],
};

describe('TorrentsService.lookupOne', () => {
  it('stores what the provider found and says who answered', async () => {
    expect(await torrents.lookupOne('tt1', [provider(FOUND)])).toEqual({
      provider: 'apibay',
      status: 'success',
    });
    expect(raw.prepare('SELECT info_hash FROM torrents').all()).toEqual([
      { info_hash: 'abc123' },
    ]);
  });
});

describe('TorrentsService.lookupMany', () => {
  it('walks the films given and summarises the outcomes', async () => {
    const summary = await torrents.lookupMany({
      imdbIds: ['tt1', 'tt2'],
      providers: [provider(FOUND)],
      limit: 2,
      skippedTooFresh: 3,
    });

    expect(summary).toMatchObject({
      scanned: 2,
      success: 2,
      empty: 0,
      errors: 0,
      totalStored: 2,
      skippedTooFresh: 3,
      byProvider: { apibay: 2 },
      exhausted: true,
    });
  });

  it('is not exhausted while the list is shorter than the limit', async () => {
    const summary = await torrents.lookupMany({
      imdbIds: ['tt1'],
      providers: [provider(EMPTY)],
      limit: 5,
      skippedTooFresh: 0,
    });

    expect(summary).toMatchObject({ scanned: 1, empty: 1, exhausted: false });
  });
});

function fakeProvider(
  name: TorrentProviderName,
  result: LookupResult,
): TorrentProvider {
  return { name, search: async () => result };
}

const RESOLVE_SUCCESS: LookupResult = {
  status: 'success',
  torrents: [
    {
      infoHash: 'deadbeef',
      title: 'x',
      rawTitle: 'x',
      source: 'x',
      seeders: 1,
      sizeBytes: 1,
      quality: null,
      isHdr: false,
      isRemux: false,
    },
  ],
  rawResponse: '{}',
};
const RESOLVE_EMPTY: LookupResult = {
  status: 'empty',
  torrents: [],
  rawResponse: '{}',
};
const RESOLVE_ERROR: LookupResult = {
  status: 'error',
  torrents: [],
  rawResponse: '',
  error: 'boom',
};

describe('TorrentsService.resolve', () => {
  it("first provider's success wins", async () => {
    const r = await torrents.resolve('tt0001', [
      fakeProvider('apibay', RESOLVE_SUCCESS),
      fakeProvider('torrentio', RESOLVE_EMPTY),
    ]);
    expect(r.provider).toBe('apibay');
    expect(r.result.status).toBe('success');
  });

  it('falls through to a later provider on empty', async () => {
    const r = await torrents.resolve('tt0001', [
      fakeProvider('apibay', RESOLVE_EMPTY),
      fakeProvider('torrentio', RESOLVE_SUCCESS),
    ]);
    expect(r.provider).toBe('torrentio');
    expect(r.result.status).toBe('success');
  });

  it('falls through to a later provider on error', async () => {
    const r = await torrents.resolve('tt0001', [
      fakeProvider('apibay', RESOLVE_ERROR),
      fakeProvider('torrentio', RESOLVE_SUCCESS),
    ]);
    expect(r.provider).toBe('torrentio');
    expect(r.result.status).toBe('success');
  });

  it("returns first 'empty' when nobody succeeds but somebody is empty", async () => {
    const r = await torrents.resolve('tt0001', [
      fakeProvider('apibay', RESOLVE_ERROR),
      fakeProvider('torrentio', RESOLVE_EMPTY),
    ]);
    expect(r.provider).toBe('torrentio');
    expect(r.result.status).toBe('empty');
  });

  it('records every attempt in the attempt log', async () => {
    const r = await torrents.resolve('tt0001', [
      fakeProvider('apibay', RESOLVE_ERROR),
      fakeProvider('torrentio', RESOLVE_EMPTY),
      fakeProvider('apibay', RESOLVE_SUCCESS),
    ]);
    expect(r.attempted.map((a) => a.provider)).toEqual([
      'apibay',
      'torrentio',
      'apibay',
    ]);
  });

  it('treats thrown errors as a failure attempt and continues', async () => {
    const throwing: TorrentProvider = {
      name: 'apibay',
      search: async () => {
        throw new Error('network');
      },
    };
    const r = await torrents.resolve('tt0001', [
      throwing,
      fakeProvider('torrentio', RESOLVE_SUCCESS),
    ]);
    expect(r.provider).toBe('torrentio');
    expect(r.attempted[0]).toMatchObject({
      provider: 'apibay',
      status: 'error',
    });
  });

  it('rejects an empty provider list', async () => {
    await expect(torrents.resolve('tt0001', [])).rejects.toThrow(
      AT_LEAST_ONE_ERROR,
    );
  });
});
