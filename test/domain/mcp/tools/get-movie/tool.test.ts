/* eslint-disable @typescript-eslint/no-unsafe-type-assertion -- the fixtures carry only the fields the code under test reads, so they are partial rows */
import { describe, expect, it } from '@jest/globals';

import { GetMovieTool } from '@/domain/mcp/tools/get-movie/tool';
import type { ReadCatalog, ScoredMovie } from '@/domain/workflows';

/** A catalogue with one movie, read the way the tool reads it. */
function catalogWith(imdbId: string): ReadCatalog {
  const movie = {
    row: {
      imdb_id: imdbId,
      tmdb_title: 'Known',
      tmdb_year: 2026,
      poster_path: null,
      director: null,
      talent_score: null,
      release_date: null,
      first_posted_at: null,
      first_seen_at: '2026-12-12T00:00:00Z',
      runtime: null,
      original_language: 'en',
      vote_average: null,
      imdb_rating: null,
      metacritic_score: null,
      rt_score: null,
      latest_release_title: null,
    },
    genres: [],
    cast: [],
    score: 10,
    tier: 'B',
  } as unknown as ScoredMovie;
  return { view: async () => ({ movies: [movie] }) } as unknown as ReadCatalog;
}

describe('GetMovieTool', () => {
  it('returns the movie with the given IMDb id', async () => {
    const result = await new GetMovieTool().handle(
      { imdb_id: 'tt0000001' },
      { catalog: catalogWith('tt0000001') },
    );
    expect(result.structuredContent).toMatchObject({
      imdb_id: 'tt0000001',
      title: 'Known',
    });
  });

  it('reports an error when no movie has the id', async () => {
    const result = await new GetMovieTool().handle(
      { imdb_id: 'tt0000002' },
      { catalog: catalogWith('tt0000001') },
    );
    expect(result.isError).toBe(true);
  });

  it('refuses an id that is not an IMDb id', async () => {
    await expect(
      new GetMovieTool().handle(
        { imdb_id: 'not-an-id' },
        { catalog: catalogWith('tt0000001') },
      ),
    ).rejects.toThrow();
  });
});

/* eslint-enable @typescript-eslint/no-unsafe-type-assertion -- end of the fixtures */
