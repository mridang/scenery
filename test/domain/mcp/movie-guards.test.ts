import { describe, expect, it } from '@jest/globals';

import { isMovieCard, isMovieListData } from '@/domain/mcp/movie-guards';

const CARD = {
  imdb_id: 'tt0111161',
  title: 'The Shawshank Redemption',
  genres: ['Drama'],
  cast: ['Tim Robbins'],
};

describe('isMovieCard', () => {
  it('accepts a card with the fields the views draw', () => {
    expect(isMovieCard(CARD)).toBe(true);
  });

  it('refuses a value without a title', () => {
    expect(isMovieCard({ ...CARD, title: 3 })).toBe(false);
  });

  it('refuses null', () => {
    expect(isMovieCard(null)).toBe(false);
  });
});

describe('isMovieListData', () => {
  it('accepts a list whose every movie is a card', () => {
    expect(isMovieListData({ movies: [CARD] })).toBe(true);
  });

  it('refuses a list with a movie that is not a card', () => {
    expect(isMovieListData({ movies: [{ imdb_id: 'tt1' }] })).toBe(false);
  });
});
