import { beforeEach, describe, expect, it } from '@jest/globals';

import { databaseFrom } from '@/domain/db/client';
import { PeopleRepository, PeopleService } from '@/domain/modules/people';
import { APP_MIGRATIONS } from '../../../helpers/db/migrations';
import { sqliteD1 } from '../../../helpers/db/sqlite-d1';
import type { Result } from '@/domain/http/client';
import type {
  MovieReferences,
  PersonSource,
  TmdbPersonResponse,
} from '@/domain/modules/people';
import type { DatabaseSync } from 'node:sqlite';

let raw: DatabaseSync;
let repo: PeopleRepository;

beforeEach(() => {
  const built = sqliteD1(...APP_MIGRATIONS);
  raw = built.raw;
  repo = new PeopleRepository(databaseFrom(built.d1));
});

/** A person source that answers from a table of people and records the ids it was asked for. */
class FakeSource implements PersonSource {
  public readonly asked: number[] = [];

  public constructor(
    private readonly people: Map<number, TmdbPersonResponse>,
  ) {}

  public readonly getPersonWithCredits = async (
    personId: number,
  ): Promise<Result<TmdbPersonResponse>> => {
    this.asked.push(personId);
    const person = this.people.get(personId);
    return person
      ? { ok: true, value: person, raw: '{"p":1}', status: 200 }
      : { ok: false, error: 'http 500', raw: '', status: 500 };
  };
}

/** Film references backed by plain data. */
class FakeReferences implements MovieReferences {
  public constructor(
    private readonly everyone: readonly number[],
    private readonly byMovie: Readonly<Record<string, number[]>> = {},
  ) {}

  public readonly all = async (): Promise<Set<number>> =>
    new Set(this.everyone);

  public readonly forMovie = async (imdbId: string): Promise<number[]> =>
    this.byMovie[imdbId] ?? [];
}

const pitt: TmdbPersonResponse = {
  id: 287,
  name: 'Brad Pitt',
  movie_credits: {
    cast: [{ id: 1, vote_count: 99 }],
    crew: [{ id: 2, job: 'Director', vote_count: 900 }],
  },
};

const stored = (): unknown[] =>
  raw
    .prepare(
      'SELECT id, name, prestige_score, total_credits FROM tmdb_people ORDER BY id',
    )
    .all();

describe('PeopleService.enrichOne', () => {
  it('returns false and stores nothing when the person fetch fails', async () => {
    const service = new PeopleService(
      new FakeSource(new Map<number, TmdbPersonResponse>()),
      repo,
      new FakeReferences([]),
    );

    expect(await service.enrichOne(287)).toBe(false);
    expect(stored()).toEqual([]);
  });

  it('stores the person with a prestige computed from vote counts', async () => {
    const service = new PeopleService(
      new FakeSource(new Map([[287, pitt]])),
      repo,
      new FakeReferences([]),
    );

    expect(await service.enrichOne(287)).toBe(true);
    expect(stored()).toEqual([
      { id: 287, name: 'Brad Pitt', prestige_score: 3, total_credits: 2 },
    ]);
  });
});

describe('PeopleService.listPendingIds', () => {
  it('returns nothing when no film credits anyone', async () => {
    const service = new PeopleService(
      new FakeSource(new Map<number, TmdbPersonResponse>()),
      repo,
      new FakeReferences([]),
    );

    expect(await service.listPendingIds(10)).toEqual([]);
  });

  it('lists credited people that are not stored, capped by the limit', async () => {
    await new PeopleService(
      new FakeSource(new Map([[287, pitt]])),
      repo,
      new FakeReferences([]),
    ).enrichOne(287);
    const service = new PeopleService(
      new FakeSource(new Map<number, TmdbPersonResponse>()),
      repo,
      new FakeReferences([287, 5, 6, 7]),
    );

    expect(await service.listPendingIds(10)).toEqual([5, 6, 7]);
    expect(await service.listPendingIds(2)).toEqual([5, 6]);
  });

  it('includes stored people that still have no prestige score', async () => {
    raw
      .prepare(
        `INSERT INTO tmdb_people (id, fetched_at) VALUES (9, '2026-06-01')`,
      )
      .run();
    const service = new PeopleService(
      new FakeSource(new Map<number, TmdbPersonResponse>()),
      repo,
      new FakeReferences([9]),
    );

    expect(await service.listPendingIds(10)).toEqual([9]);
  });
});

describe('PeopleService.enrichForMovie', () => {
  it('fetches only the credited people that are not stored yet', async () => {
    const source = new FakeSource(
      new Map([
        [287, pitt],
        [5, { id: 5, name: 'Five' }],
      ]),
    );
    const service = new PeopleService(
      source,
      repo,
      new FakeReferences([], { tt1: [287, 5] }),
    );
    await service.enrichOne(287);
    source.asked.length = 0;

    expect(await service.enrichForMovie('tt1')).toBe(1);
    expect(source.asked).toEqual([5]);
  });

  it('does nothing for a film that credits nobody', async () => {
    const source = new FakeSource(new Map<number, TmdbPersonResponse>());
    const service = new PeopleService(source, repo, new FakeReferences([]));

    expect(await service.enrichForMovie('tt404')).toBe(0);
    expect(source.asked).toEqual([]);
  });
});

describe('PeopleService.prestigeById', () => {
  it('maps each person to their prestige', async () => {
    const service = new PeopleService(
      new FakeSource(new Map([[287, pitt]])),
      repo,
      new FakeReferences([]),
    );
    await service.enrichOne(287);

    expect([...(await service.prestigeById())]).toEqual([[287, 3]]);
  });
});
