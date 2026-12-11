import { beforeEach, describe, expect, it } from '@jest/globals';

import { databaseFrom } from '@/domain/db/client';
import { MovieRepository, MoviesService } from '@/domain/modules/movies';
import { SourcesRepository, SourcesService } from '@/domain/modules/sources';
import { ScrapeSources } from '@/domain/workflows';
import { APP_MIGRATIONS } from '../../helpers/db/migrations';
import { sqliteD1 } from '../../helpers/db/sqlite-d1';
import type { Source } from '@/domain/modules/sources';
import type { DatabaseSync } from 'node:sqlite';

let raw: DatabaseSync;
let sources: SourcesService;
let movies: MoviesService;

/** A source whose first page fails and whose later pages hold one release each. */
const source: Source = {
  slug: 'scnsrc',
  baseUrl: 'https://example.test/',
  fetcherLabel: 'test',
  pageUrl: (page) => `https://example.test/page/${page}/`,
  fetchPage: async (page) =>
    page === 1
      ? { ok: false, httpStatus: 500, error: 'boom', byteSize: 0 }
      : { ok: true, httpStatus: 200, html: `<p>${page}</p>`, byteSize: 8 },
  extract: (html) => [
    {
      externalId: html,
      imdbId: `tt${html.length}${html.codePointAt(3)}`,
      title: html,
      url: `https://example.test/${html}`,
      postHtml: html,
    },
  ],
};

beforeEach(() => {
  const built = sqliteD1(...APP_MIGRATIONS);
  raw = built.raw;
  const db = databaseFrom(built.d1);
  sources = new SourcesService(new SourcesRepository(db), { scnsrc: source });
  movies = new MoviesService(new MovieRepository(db));
});

describe('scrapeSources', () => {
  it('records the releases of every page that was fetched, in order', async () => {
    const results = await new ScrapeSources(sources, movies).run({
      sourceSlug: 'scnsrc',
      pageNumbers: [1, 2, 3],
    });

    expect(results.map((result) => result.status)).toEqual([
      'failed',
      'success',
      'success',
    ]);
    expect(
      raw.prepare(`SELECT title FROM releases ORDER BY id`).all(),
    ).toHaveLength(2);
    expect(raw.prepare(`SELECT COUNT(*) AS n FROM movies`).get()?.['n']).toBe(
      2,
    );
  });

  it('throws when the source is not registered', async () => {
    await expect(
      new ScrapeSources(sources, movies).run({
        sourceSlug: 'missing',
        pageNumbers: [1],
      }),
    ).rejects.toThrow('unknown source: missing');
  });
});
