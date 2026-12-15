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
  { length: 8 },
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

/** Whether the tile of a film is a big one. */
const big = (markup: string, id: number): boolean =>
  markup
    .split('class="scn-tile ')
    .find((tile) => tile.includes(`title/tt${id}/`))!
    .startsWith('scn-big');

describe('MovieGrid', () => {
  it('makes the most voted films big until there are scores', () => {
    const markup = htmlAt(<MovieGrid movies={movies} layout="mosaic" />);

    expect([big(markup, 0), big(markup, 7)]).toEqual([false, true]);
  });

  it('makes the best learned scores big', () => {
    const scores = new Map(
      movies.map((movie, index) => [movie.row.imdb_id, -index]),
    );
    const markup = htmlAt(
      <MovieGrid movies={movies} layout="mosaic" scores={scores} />,
    );

    expect([big(markup, 0), big(markup, 7)]).toEqual([true, false]);
  });

  it.each(['mosaic', 'uniform'])(
    'shows the answer buttons to the owner only (%s)',
    (layout) => {
      expect(
        htmlAt(<MovieGrid movies={movies} layout={layout} />),
      ).not.toContain('aria-pressed');
      expect(
        htmlAt(
          <MovieGrid
            movies={movies}
            layout={layout}
            answers={new Map<string, number>()}
          />,
        ),
      ).toContain('aria-pressed');
    },
  );
});
