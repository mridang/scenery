/* eslint-disable tailwindcss/no-custom-classname -- the classes below are defined in this file's own style element, not Tailwind */

/**
 * @packageDocumentation
 *
 * The movie list, an MCP Apps View rendered when `list_movies` runs: a poster
 * grid with each movie's score and title.
 */

import { STYLES } from '../../apps/styles';
import { useWidgetData } from '../../apps/use-widget-data';
import { isMovieListData } from '../../movie-guards';
import type { ReactElement } from 'react';
import type { MovieCard, MovieListData } from '../../movie-types';
import type { ViewState } from '../../apps/view-state';

/** The grid's own styles, after the shared ones. */
const GRID_STYLES = `
.movie-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 12px; list-style: none; padding: 0; margin: 0; }
.movie-tile img { width: 100%; aspect-ratio: 2 / 3; object-fit: cover; border-radius: 8px; background: #222; }
.movie-tile .title { display: block; margin-top: 6px; font-size: 13px; }
.movie-tile .meta { display: block; font-size: 11px; opacity: 0.7; }
`;

/** The score, to one decimal place, as a person reads it. */
const SCORE = new Intl.NumberFormat('en', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** One movie in the grid. */
function MovieTile({ movie }: Readonly<{ movie: MovieCard }>): ReactElement {
  return (
    <li className="movie-tile">
      {movie.poster_url ? (
        <img src={movie.poster_url} alt={movie.title} loading="lazy" />
      ) : (
        <div aria-hidden="true" />
      )}
      <span className="title">{movie.title}</span>
      <span className="meta">
        {movie.year ?? 'Unknown year'} · score {SCORE.format(movie.score)}
      </span>
    </li>
  );
}

/** What the list shows for each state of the data. */
function ListBody({
  state,
}: Readonly<{ state: ViewState<MovieListData> }>): ReactElement {
  if (state.phase === 'failed') {
    return <p>{state.message}</p>;
  }
  if (state.phase !== 'ready') {
    return <p>Loading movies…</p>;
  }
  if (state.data.movies.length === 0) {
    return <p>No movies match.</p>;
  }
  return (
    <ul className="movie-grid">
      {state.data.movies.map((movie) => (
        <MovieTile key={movie.imdb_id} movie={movie} />
      ))}
    </ul>
  );
}

/** The View: connects to the host and draws the movie grid. */
export function View(): ReactElement {
  const { state } = useWidgetData('scenery-movie-list', isMovieListData);
  return (
    <>
      <style>{STYLES}</style>
      <style>{GRID_STYLES}</style>
      <ListBody state={state} />
    </>
  );
}

/* eslint-enable tailwindcss/no-custom-classname -- the classes above are defined in this file. */
