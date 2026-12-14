/* eslint-disable @typescript-eslint/no-unsafe-type-assertion -- the fixtures carry only the fields the code under test reads, so they are partial rows */
import { describe, expect, it } from '@jest/globals';

import { ListMoviesTool } from '@/domain/mcp/tools/list-movies/tool';
import type { ReadCatalog, ScoredMovie } from '@/domain/workflows';
import type { MovieListData } from '@/domain/mcp/movie-types';

/** A catalogue with one fixed set of movies, read the way the tool reads it. */
function catalogOf(movies: readonly ScoredMovie[]): ReadCatalog {
  return {
    view: async () => ({ movies }),
  } as unknown as ReadCatalog;
}

/** A scored movie with the fields the tool's card reads. */
function scored(imdbId: string, title: string, score: number): ScoredMovie {
  return {
    row: {
      imdb_id: imdbId,
      tmdb_title: title,
      tmdb_year: 2026,
      poster_path: null,
      director: null,
      talent_score: 1,
      release_date: null,
      first_posted_at: '2026-12-12T00:00:00Z',
      first_seen_at: '2026-12-12T00:00:00Z',
      runtime: null,
      original_language: 'en',
      vote_average: null,
      imdb_rating: null,
      metacritic_score: null,
      rt_score: null,
      latest_release_title: null,
    },
    genres: ['Drama'],
    cast: [],
    score,
    tier: 'A',
  } as unknown as ScoredMovie;
}

describe('ListMoviesTool', () => {
  it('returns at most the limit and reports how many matched', async () => {
    const catalog = catalogOf([
      scored('tt1', 'One', 90),
      scored('tt2', 'Two', 80),
      scored('tt3', 'Three', 70),
    ]);
    const result = await new ListMoviesTool().handle({ limit: 2 }, { catalog });
    expect(result.structuredContent).toMatchObject({ matched: 3 });
    expect((result.structuredContent as MovieListData).movies).toHaveLength(2);
  });

  it('keeps only the movies that pass the filters', async () => {
    const catalog = catalogOf([
      scored('tt1', 'Alpha', 90),
      scored('tt2', 'Beta', 40),
    ]);
    const result = await new ListMoviesTool().handle(
      { min_score: 50 },
      { catalog },
    );
    expect(result.structuredContent).toMatchObject({ matched: 1 });
  });

  it('refuses an argument the schema does not name', async () => {
    const catalog = catalogOf([]);
    await expect(
      new ListMoviesTool().handle({ bogus: true }, { catalog }),
    ).rejects.toThrow();
  });
});

/* eslint-enable @typescript-eslint/no-unsafe-type-assertion -- end of the fixtures */
