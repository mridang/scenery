import { beforeEach, describe, expect, it } from '@jest/globals';

import { databaseFrom } from '@/domain/db/client';
import { SourcesRepository, SourcesService } from '@/domain/modules/sources';
import { APP_MIGRATIONS } from '../../../helpers/db/migrations';
import { sqliteD1 } from '../../../helpers/db/sqlite-d1';
import type {
  ExtractedRelease,
  FetchResult,
  Source,
  SourceSlug,
} from '@/domain/modules/sources';
import type { DatabaseSync } from 'node:sqlite';

let raw: DatabaseSync;
let repo: SourcesRepository;

beforeEach(() => {
  const built = sqliteD1(...APP_MIGRATIONS);
  raw = built.raw;
  repo = new SourcesRepository(databaseFrom(built.d1));
});

function release(id: string): ExtractedRelease {
  return {
    externalId: id,
    imdbId: `tt${id}`,
    title: `Title ${id}`,
    url: `https://example.test/${id}`,
    postHtml: `<div id="post-${id}"></div>`,
  };
}

/** A fully controllable source. */
function fakeSource(opts: {
  slug: SourceSlug;
  fetch: (pageNumber: number) => Promise<FetchResult>;
  releases?: ExtractedRelease[];
}): Source {
  return {
    slug: opts.slug,
    baseUrl: `https://example.test/${opts.slug}/`,
    fetcherLabel: `fetcher-${opts.slug}`,
    pageUrl: (n) => `https://example.test/${opts.slug}/page/${n}/`,
    fetchPage: opts.fetch,
    extract: () => opts.releases ?? [],
  };
}

const count = (table: string): number =>
  Number(raw.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get()?.['n']);

describe('SourcesService.scrapePage', () => {
  it('stores the snapshot and hands back the releases of a successful page', async () => {
    const service = new SourcesService(repo, {
      scnsrc: fakeSource({
        slug: 'scnsrc',
        fetch: async () => ({
          ok: true,
          httpStatus: 200,
          html: '<html>page</html>',
          byteSize: 17,
        }),
        releases: [release('1'), release('2')],
      }),
    });

    const page = await service.scrapePage('scnsrc', 1);

    expect(page.result.status).toBe('success');
    expect(page.result.releasesUpserted).toBe(2);
    expect(page.releases.map((found) => found.externalId)).toEqual(['1', '2']);
    expect(count('page_snapshots')).toBe(1);
    expect(count('fetch_attempts')).toBe(1);
  });

  it('records a failed attempt without throwing when a fetch fails', async () => {
    const service = new SourcesService(repo, {
      scnsrc: fakeSource({
        slug: 'scnsrc',
        fetch: async () => ({
          ok: false,
          httpStatus: 403,
          error: 'blocked',
          byteSize: 0,
        }),
      }),
    });

    const page = await service.scrapePage('scnsrc', 1);

    expect(page.result).toMatchObject({
      status: 'failed',
      httpStatus: 403,
      error: 'blocked',
    });
    expect(page.releases).toEqual([]);
    expect(count('page_snapshots')).toBe(0);
    expect(
      raw.prepare(`SELECT status FROM fetch_attempts`).get()?.['status'],
    ).toBe('failed');
  });

  it('counts the attempts of a page on from the last one', async () => {
    const service = new SourcesService(repo, {
      scnsrc: fakeSource({
        slug: 'scnsrc',
        fetch: async () => ({ ok: false, error: 'boom', byteSize: 0 }),
      }),
    });

    await service.scrapePage('scnsrc', 1);
    const second = await service.scrapePage('scnsrc', 1);

    expect(second.result.attemptNumber).toBe(2);
  });

  it('throws when the requested source slug is not registered', async () => {
    const service = new SourcesService(repo, {});

    await expect(service.scrapePage('missing', 1)).rejects.toThrow(
      'unknown source: missing',
    );
  });

  it('throws when the source is registered but not seeded in the db', async () => {
    raw.exec(`DELETE FROM sources WHERE slug = 'scnsrc'`);
    const service = new SourcesService(repo, {
      scnsrc: fakeSource({
        slug: 'scnsrc',
        fetch: async () => ({ ok: true, html: '', byteSize: 0 }),
      }),
    });

    await expect(service.scrapePage('scnsrc', 1)).rejects.toThrow('not in db');
  });

  it('lists the slugs of the registered sources', () => {
    const fetch = async (): Promise<FetchResult> => ({ ok: true, byteSize: 0 });
    const service = new SourcesService(repo, {
      scnsrc: fakeSource({ slug: 'scnsrc', fetch }),
      ddlvalley: fakeSource({ slug: 'ddlvalley', fetch }),
    });

    expect(service.slugs()).toEqual(['scnsrc', 'ddlvalley']);
  });
});
