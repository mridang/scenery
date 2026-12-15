import { AnswerButtons } from './answer-buttons';
import { MovieCardMosaic, MovieCardUniform } from './movie-card';
import type { ScoredMovie } from '@/domain/workflows';

/** No scorer has run. */
const NO_SCORES: ReadonlyMap<string, number> = new Map<string, number>();

/**
 * Either grid the catalog renders into. Mosaic interleaves a small set
 * of "big" 2×2 tiles (the top-by-votes titles) with regular ones, so
 * the page reads as a magazine spread rather than a sortable list.
 * Uniform is the conventional rectangular grid — same data, no rhythm.
 */
export function MovieGrid({
  movies,
  layout,
  scores = NO_SCORES,
  answers,
}: Readonly<{
  movies: readonly ScoredMovie[];
  layout: string;
  /** The learned scores by film; empty until a scorer has run. */
  scores?: ReadonlyMap<string, number>;
  /** The owner's answers by film; absent for everyone but the owner. */
  answers?: ReadonlyMap<string, number>;
}>) {
  const buttons = (imdbId: string) =>
    answers ? (
      <AnswerButtons imdbId={imdbId} answer={answers.get(imdbId)} />
    ) : null;

  if (layout === 'mosaic') {
    const ordered = mosaicOrder(movies, scores);
    return (
      <div className="scn-mosaic">
        {ordered.map(({ movie, big }) => (
          <MovieCardMosaic
            key={movie.row.imdb_id}
            movie={movie}
            big={big}
            actions={buttons(movie.row.imdb_id)}
          />
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(198px,1fr))] gap-x-[18px] gap-y-[26px]">
      {movies.map((movie) => (
        <MovieCardUniform
          key={movie.row.imdb_id}
          movie={movie}
          actions={buttons(movie.row.imdb_id)}
        />
      ))}
    </div>
  );
}

/**
 * Pick the ~6 titles to render as 2×2 "big" tiles: the best by the learned
 * score, or the most popular (by TMDB vote count) until there is one. Then then weave them through the smalls at roughly even
 * intervals so the eye encounters one every few rows instead of a
 * top-heavy clump.
 */
function mosaicOrder(
  movies: readonly ScoredMovie[],
  scores: ReadonlyMap<string, number>,
): Array<{ movie: ScoredMovie; big: boolean }> {
  const BIG_COUNT = 6;
  const rank = (movie: ScoredMovie): number =>
    scores.size > 0
      ? (scores.get(movie.row.imdb_id) ?? Number.NEGATIVE_INFINITY)
      : (movie.row.vote_count ?? 0);
  const popularity = [...movies]
    .toSorted((a, b) => rank(b) - rank(a))
    .slice(0, BIG_COUNT);
  const bigIds = new Set(popularity.map((movie) => movie.row.imdb_id));

  const bigs = movies.filter((movie) => bigIds.has(movie.row.imdb_id));
  const smalls = movies.filter((movie) => !bigIds.has(movie.row.imdb_id));

  const gapN = Math.max(2, Math.round(smalls.length / (bigs.length + 1)));
  const woven = smalls.flatMap((small, index) => {
    const big =
      (index + 1) % gapN === 0 ? bigs[(index + 1) / gapN - 1] : undefined;
    return big
      ? [
          { movie: small, big: false },
          { movie: big, big: true },
        ]
      : [{ movie: small, big: false }];
  });
  const rest = bigs
    .slice(Math.floor(smalls.length / gapN))
    .map((movie) => ({ movie, big: true }));
  return [...woven, ...rest];
}
