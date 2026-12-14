/* eslint-disable @typescript-eslint/no-unsafe-type-assertion -- the fixtures carry only the fields the code under test reads, so they are partial rows */
import { describe, expect, it } from '@jest/globals';

import { MovieFilter } from '@/domain/mcp/tools/list-movies/filter';
import type { ScoredMovie } from '@/domain/workflows';

const NOW = Date.parse('2026-12-14T00:00:00Z');

/** A scored movie with only the fields the filter reads. */
function movie(overrides: {
  readonly title?: string;
  readonly posted?: string;
  readonly genres?: readonly string[];
  readonly score?: number;
  readonly talent?: number | null;
}): ScoredMovie {
  return {
    row: {
      tmdb_title: overrides.title ?? 'Alpha',
      first_posted_at: overrides.posted ?? '2026-12-12T00:00:00Z',
      first_seen_at: '2026-12-01T00:00:00Z',
      talent_score: overrides.talent === undefined ? 5 : overrides.talent,
    },
    genres: overrides.genres ?? ['Drama'],
    score: overrides.score ?? 50,
  } as unknown as ScoredMovie;
}

describe('MovieFilter', () => {
  it('keeps everything when no filter is set', () => {
    expect(new MovieFilter({}, NOW).keeps(movie({}))).toBe(true);
  });

  it('drops a movie posted before the window', () => {
    const filter = new MovieFilter({ sinceMs: 7 * 86_400_000 }, NOW);
    expect(filter.keeps(movie({ posted: '2026-11-01T00:00:00Z' }))).toBe(false);
  });

  it('keeps a movie posted inside the window', () => {
    const filter = new MovieFilter({ sinceMs: 7 * 86_400_000 }, NOW);
    expect(filter.keeps(movie({ posted: '2026-12-12T00:00:00Z' }))).toBe(true);
  });

  it('matches the title case-insensitively', () => {
    const filter = new MovieFilter({ title: 'alp' }, NOW);
    expect(filter.keeps(movie({ title: 'Alpha' }))).toBe(true);
    expect(filter.keeps(movie({ title: 'Beta' }))).toBe(false);
  });

  it('matches a genre by name', () => {
    const filter = new MovieFilter({ genre: 'drama' }, NOW);
    expect(filter.keeps(movie({ genres: ['Drama'] }))).toBe(true);
    expect(filter.keeps(movie({ genres: ['Comedy'] }))).toBe(false);
  });

  it('drops a movie below the minimum score', () => {
    const filter = new MovieFilter({ minScore: 60 }, NOW);
    expect(filter.keeps(movie({ score: 59 }))).toBe(false);
    expect(filter.keeps(movie({ score: 60 }))).toBe(true);
  });

  it('drops a movie below the minimum talent, treating unknown talent as zero', () => {
    const filter = new MovieFilter({ minTalent: 10 }, NOW);
    expect(filter.keeps(movie({ talent: 9 }))).toBe(false);
    expect(filter.keeps(movie({ talent: null }))).toBe(false);
    expect(filter.keeps(movie({ talent: 10 }))).toBe(true);
  });
});

/* eslint-enable @typescript-eslint/no-unsafe-type-assertion -- end of the fixtures */
