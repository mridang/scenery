import { AnswerButtons } from './answer-buttons';
import { MovieCardMosaic, MovieCardUniform } from './movie-card';
import type { TileSize } from './movie-card';
import type { ScoredMovie } from '@/domain/workflows';

/** No scorer has run. */
const NO_SCORES: ReadonlyMap<string, number> = new Map<string, number>();

/** How many films share one round of large and medium tiles: one page. */
const BATCH = 48;

/** How many of a batch are large, and how many medium. */
const BIG_COUNT = 6;
const MEDIUM_COUNT = 12;

/** The answers that enlarge a film: want is large, maybe is medium. */
const SIZE_OF_ANSWER: ReadonlyMap<number, TileSize> = new Map([
  [2, 'big'],
  [1, 'medium'],
]);

/**
 * Either grid the catalog renders into. Mosaic keeps the films in the order
 * given and draws the more promising ones larger. Uniform is the conventional
 * rectangular grid: same data, no rhythm.
 */
export function MovieGrid({
  movies,
  layout,
  scores = NO_SCORES,
  answers,
  canAnswer = false,
}: Readonly<{
  movies: readonly ScoredMovie[];
  layout: string;
  /** The learned scores by film; empty until a scorer has run. */
  scores?: ReadonlyMap<string, number>;
  /** The owner's answers by film, which size the tiles. */
  answers?: ReadonlyMap<string, number>;
  /** Whether to show the owner's answer buttons. */
  canAnswer?: boolean;
}>) {
  const buttons = (imdbId: string) =>
    canAnswer ? (
      <AnswerButtons imdbId={imdbId} answer={answers?.get(imdbId)} />
    ) : null;

  if (layout === 'mosaic') {
    const sizes = tileSizes(movies, scores, answers);
    return (
      <div className="scn-mosaic">
        {movies.map((movie) => (
          <MovieCardMosaic
            key={movie.row.imdb_id}
            movie={movie}
            size={sizes.get(movie.row.imdb_id)}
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
 * The films that are not small. In each batch, the best unanswered films by the
 * learned score (by TMDB vote count until there is one) are large, then medium.
 * An answered film takes its size from the answer instead.
 */
function tileSizes(
  movies: readonly ScoredMovie[],
  scores: ReadonlyMap<string, number>,
  answers: ReadonlyMap<string, number> = NO_SCORES,
): ReadonlyMap<string, TileSize> {
  const rank = (movie: ScoredMovie): number =>
    scores.size > 0
      ? (scores.get(movie.row.imdb_id) ?? -Number.MAX_VALUE)
      : (movie.row.vote_count ?? 0);
  const batches = Array.from(
    { length: Math.ceil(movies.length / BATCH) },
    (_, index) => movies.slice(index * BATCH, (index + 1) * BATCH),
  );
  return new Map(
    batches.flatMap((batch) => {
      const best = batch
        .filter((movie) => !answers.has(movie.row.imdb_id))
        .toSorted((a, b) => rank(b) - rank(a))
        .map((movie, place): [string, TileSize] => [
          movie.row.imdb_id,
          sizeAt(place),
        ]);
      const answered = batch.flatMap((movie): [string, TileSize][] => {
        const answer = answers.get(movie.row.imdb_id);
        return answer === undefined
          ? []
          : [[movie.row.imdb_id, SIZE_OF_ANSWER.get(answer) ?? 'small']];
      });
      return [...best, ...answered];
    }),
  );
}

/** The size of the film at a place in its batch's ranking. */
function sizeAt(place: number): TileSize {
  if (place < BIG_COUNT) {
    return 'big';
  }
  return place < BIG_COUNT + MEDIUM_COUNT ? 'medium' : 'small';
}
