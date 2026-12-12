import { describe, expect, it } from '@jest/globals';

import { Prestige } from '@/domain/modules/people';

describe('Prestige.of', () => {
  it('weighs cast votes and director votes on a log10 scale', () => {
    const score = Prestige.of({
      movie_credits: {
        cast: [{ id: 1, vote_count: 99 }],
        crew: [{ id: 2, job: 'Director', vote_count: 900 }],
      },
    });

    expect(score.prestige).toBeCloseTo(3, 10);
    expect(score.totalCredits).toBe(2);
  });

  it('ignores crew credits that are not directing', () => {
    const score = Prestige.of({
      movie_credits: {
        crew: [{ id: 2, job: 'Producer', vote_count: 5000 }],
      },
    });

    expect(score).toEqual({ prestige: 0, totalCredits: 0 });
  });

  it('scores a person with no credits as zero', () => {
    expect(Prestige.of({})).toEqual({ prestige: 0, totalCredits: 0 });
  });
});
