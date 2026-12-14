import { describe, expect, it } from '@jest/globals';

import { OmdbService } from '@/domain/modules/omdb';
import type { Result } from '@/domain/http/client';
import type {
  OmdbApi,
  OmdbEnrichResult,
  OmdbResponse,
  RatingsStore,
} from '@/domain/modules/omdb';

const RATINGS = {
  imdb_rating: 7.5,
  imdb_votes: 10,
  metacritic_score: null,
  rt_score: 90,
};

const FOUND: Result<OmdbResponse> = {
  ok: true,
  value: { response: 'True', error: null, ratings: RATINGS },
  raw: 'found-body',
  status: 200,
};
const MISSING: Result<OmdbResponse> = {
  ok: true,
  value: { response: 'False', error: 'Movie not found!', ratings: RATINGS },
  raw: 'missing-body',
  status: 200,
};
const BROKEN: Result<OmdbResponse> = {
  ok: false,
  error: 'http 500',
  raw: 'broken-body',
  status: 500,
};

/** An OMDb API that answers each IMDb id from a table. */
class FakeApi implements OmdbApi {
  public constructor(
    private readonly answers: Readonly<Record<string, Result<OmdbResponse>>>,
  ) {}

  public readonly fetchByImdb = async (
    imdbId: string,
  ): Promise<Result<OmdbResponse>> => this.answers[imdbId] ?? BROKEN;
}

/** An in-memory ratings store that records what it was asked and what was persisted. */
class MemoryStore implements RatingsStore {
  public readonly limits: number[] = [];
  public readonly saved: {
    imdbId: string;
    result: OmdbEnrichResult;
    at: string;
  }[] = [];

  public constructor(private readonly waiting: readonly string[]) {}

  public readonly pending = async (
    limit: number,
  ): Promise<readonly string[]> => {
    this.limits.push(limit);
    return this.waiting.slice(0, limit);
  };

  public readonly merged: string[] = [];

  public readonly merge = async (imdbId: string): Promise<void> => {
    this.merged.push(imdbId);
  };

  public readonly persist = async (
    imdbId: string,
    result: OmdbEnrichResult,
    at: string,
  ): Promise<void> => {
    this.saved.push({ imdbId, result, at });
  };
}

describe('OmdbService.enrichOne', () => {
  it('stores the ratings of a found film and returns "found"', async () => {
    const store = new MemoryStore([]);
    const service = new OmdbService(new FakeApi({ tt1: FOUND }), store);

    expect(await service.enrichOne('tt1')).toBe('found');
    expect(store.saved).toHaveLength(1);
    expect(store.saved[0]?.imdbId).toBe('tt1');
    expect(store.saved[0]?.result).toEqual({
      status: 'found',
      ratings: RATINGS,
      raw: 'found-body',
      error: null,
    });
    expect(Number.isNaN(Date.parse(store.saved[0]?.at ?? ''))).toBe(false);
  });

  it('stores a not-found outcome without ratings', async () => {
    const store = new MemoryStore([]);
    const service = new OmdbService(new FakeApi({ tt2: MISSING }), store);

    expect(await service.enrichOne('tt2')).toBe('not_found');
    expect(store.saved[0]?.result).toEqual({
      status: 'not_found',
      ratings: null,
      raw: 'missing-body',
      error: 'Movie not found!',
    });
  });

  it('stores an error outcome carrying the raw body', async () => {
    const store = new MemoryStore([]);
    const service = new OmdbService(new FakeApi({ tt3: BROKEN }), store);

    expect(await service.enrichOne('tt3')).toBe('error');
    expect(store.saved[0]?.result).toEqual({
      status: 'error',
      ratings: null,
      raw: 'broken-body',
      error: 'http 500',
    });
  });
});

describe('OmdbService.sweepPending', () => {
  it('asks the store for the limit and counts how each film ended', async () => {
    const store = new MemoryStore(['tt1', 'tt2', 'tt3', 'tt4']);
    const service = new OmdbService(
      new FakeApi({ tt1: FOUND, tt2: MISSING, tt3: BROKEN }),
      store,
    );

    const result = await service.sweepPending(3);

    expect(store.limits).toEqual([3]);
    expect(result).toEqual({ scanned: 3, found: 1, notFound: 1, errored: 1 });
    expect(store.saved.map((entry) => entry.imdbId)).toEqual([
      'tt1',
      'tt2',
      'tt3',
    ]);
  });

  it('reports zeroes when nothing is waiting', async () => {
    const service = new OmdbService(new FakeApi({}), new MemoryStore([]));

    expect(await service.sweepPending(5)).toEqual({
      scanned: 0,
      found: 0,
      notFound: 0,
      errored: 0,
    });
  });
});

describe('OmdbService.refreshOne', () => {
  it.each([
    ['found', FOUND, true, ['tt1']],
    ['not found', MISSING, true, []],
    ['errored', BROKEN, false, []],
  ])(
    'stores only an answer that knows the film (%s)',
    async (_name, answer, answered, merged) => {
      const store = new MemoryStore([]);
      const service = new OmdbService(new FakeApi({ tt1: answer }), store);
      expect([await service.refreshOne('tt1'), store.merged]).toEqual([
        answered,
        merged,
      ]);
    },
  );
});
