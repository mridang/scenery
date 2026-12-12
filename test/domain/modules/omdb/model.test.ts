import { describe, expect, it } from '@jest/globals';

import {
  OmdbOutcome,
  OmdbResponseSchema,
  OmdbScores,
} from '@/domain/modules/omdb';
import type { Result } from '@/domain/http/client';
import type { OmdbResponse } from '@/domain/modules/omdb';

const RATINGS = {
  imdb_rating: 8.7,
  imdb_votes: 2_000_000,
  metacritic_score: 73,
  rt_score: 83,
};

const ok = (response: OmdbResponse): Result<OmdbResponse> => ({
  ok: true,
  value: response,
  raw: '{"raw":true}',
  status: 200,
});

describe('OmdbOutcome.from', () => {
  it('reports a film OMDb knows as found, with its ratings', () => {
    const outcome = OmdbOutcome.from(
      ok({ response: 'True', error: null, ratings: RATINGS }),
    );

    expect(outcome).toEqual({
      status: 'found',
      ratings: RATINGS,
      raw: '{"raw":true}',
      error: null,
    });
  });

  it('reports Response "False" as not found, carrying the error text', () => {
    const outcome = OmdbOutcome.from(
      ok({ response: 'False', error: 'Incorrect IMDb ID.', ratings: RATINGS }),
    );

    expect(outcome).toEqual({
      status: 'not_found',
      ratings: null,
      raw: '{"raw":true}',
      error: 'Incorrect IMDb ID.',
    });
  });

  it('reports a failed call as an error carrying the raw body', () => {
    const outcome = OmdbOutcome.from({
      ok: false,
      error: 'http 503',
      raw: 'gateway',
      status: 503,
    });

    expect(outcome).toEqual({
      status: 'error',
      ratings: null,
      raw: 'gateway',
      error: 'http 503',
    });
  });
});

describe('OmdbScores', () => {
  it('parses decimals and treats N/A, missing and garbage as null', () => {
    expect(OmdbScores.float('8.5')).toBe(8.5);
    expect(OmdbScores.float('N/A')).toBeNull();
    expect(OmdbScores.float(undefined)).toBeNull();
    expect(OmdbScores.float('abc')).toBeNull();
  });

  it('parses whole numbers after stripping separators and percent signs', () => {
    expect(OmdbScores.int('1,234')).toBe(1234);
    expect(OmdbScores.int('85%')).toBe(85);
    expect(OmdbScores.int('N/A')).toBeNull();
    expect(OmdbScores.int(undefined)).toBeNull();
    expect(OmdbScores.int('n/a!')).toBeNull();
  });
});

describe('OmdbResponseSchema', () => {
  it('coerces the stringly-typed scores, taking Rotten Tomatoes from the ratings list', () => {
    const parsed = OmdbResponseSchema.parse({
      Response: 'True',
      imdbRating: '8.7',
      imdbVotes: '2,000,000',
      Metascore: '73',
      Ratings: [
        { Source: 'Internet Movie Database', Value: '8.7/10' },
        { Source: 'Rotten Tomatoes', Value: '83%' },
      ],
    });

    expect(parsed.ratings).toEqual(RATINGS);
    expect(parsed.error).toBeNull();
  });
});
