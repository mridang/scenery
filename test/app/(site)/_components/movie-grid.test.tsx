/**
 * @packageDocumentation
 *
 * Tests for `movie-grid`.
 */

import { describe, expect, it } from '@jest/globals';

import { MovieGrid } from '@/app/(site)/_components/movie-grid';
import { htmlAt } from '../../../helpers/render';
import type { ScoredMovie } from '@/domain/workflows';

const movies = Array.from(
  { length: 30 },
  (_, index) =>
    // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion -- the grid reads only these fields
    ({
      row: {
        imdb_id: `tt${index}`,
        tmdb_title: `Film ${index}`,
        vote_count: index,
        best_info_hash: null,
        best_quality: null,
      },
      genres: [],
      cast: [],
      studios: [],
      score: 1,
      tier: 'B',
    }) as unknown as ScoredMovie,
);

/** The size class of a film's tile, or '' when it is small. */
const size = (markup: string, id: number): string =>
  markup
    .split('class="scn-tile ')
    .find((tile) => tile.includes(`title/tt${id}/`))!
    .split(' ', 1)[0]!;

/** The sizes of the given films in a mosaic. */
const sizes = (
  ids: number[],
  props: Record<string, unknown> = {},
): string[] => {
  const markup = htmlAt(
    <MovieGrid movies={movies} layout="mosaic" {...props} />,
  );
  return ids.map((id) => size(markup, id));
};

describe('MovieGrid', () => {
  it('sizes by votes until there are scores', () => {
    expect(sizes([29, 24, 23, 12, 11])).toEqual([
      'scn-big',
      'scn-big',
      'scn-medium',
      'scn-medium',
      '',
    ]);
  });

  it('sizes by the learned score once there is one', () => {
    const scores = new Map(
      movies.map((movie, index) => [movie.row.imdb_id, -index]),
    );

    expect(sizes([0, 6, 18], { scores })).toEqual([
      'scn-big',
      'scn-medium',
      '',
    ]);
  });

  it('lets an answer set the size', () => {
    const answers = new Map([
      ['tt0', 2],
      ['tt1', 1],
      ['tt29', 0],
    ]);

    expect(sizes([0, 1, 29, 23], { answers })).toEqual([
      'scn-big',
      'scn-medium',
      '',
      'scn-big',
    ]);
  });

  it('keeps the films in the order given', () => {
    const markup = htmlAt(<MovieGrid movies={movies} layout="mosaic" />);
    const order = Array.from(markup.matchAll(/title\/tt(\d+)\//gu), (found) =>
      Number(found[1]),
    );

    expect(order).toEqual(movies.map((_, index) => index));
  });

  it.each(['mosaic', 'uniform'])(
    'shows the answer buttons to the owner only (%s)',
    (layout) => {
      const answers = new Map<string, number>();

      expect(
        htmlAt(<MovieGrid movies={movies} layout={layout} answers={answers} />),
      ).not.toContain('aria-pressed');
      expect(
        htmlAt(<MovieGrid movies={movies} layout={layout} canAnswer />),
      ).toContain('aria-pressed');
    },
  );
});
