/* eslint-disable tailwindcss/no-custom-classname -- the classes below are defined in this file's own style element, not Tailwind */

/**
 * @packageDocumentation
 *
 * The movie card, an MCP Apps View rendered when `get_movie` runs: the poster,
 * the ratings, the cast and the director.
 */

import { STYLES } from '../../apps/styles';
import { useWidgetData } from '../../apps/use-widget-data';
import { isMovieCard } from '../../movie-guards';
import type { ReactElement } from 'react';
import type { MovieCard } from '../../movie-types';
import type { ViewState } from '../../apps/view-state';

/** The card's own styles, after the shared ones. */
const CARD_STYLES = `
.movie-card { display: grid; grid-template-columns: 160px 1fr; gap: 16px; }
.movie-card img { width: 100%; border-radius: 8px; background: #222; }
.movie-card h1 { margin: 0 0 4px; font-size: 20px; }
.movie-card .facts { font-size: 13px; opacity: 0.8; }
`;

/** A number to one decimal place, as a person reads it. */
const ONE_DECIMAL = new Intl.NumberFormat('en', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/**
 * The card's ratings, as a line of words.
 *
 * @param movie - the movie
 * @returns the ratings that are known, joined with a dot
 */
function ratingsOf(movie: Readonly<MovieCard>): string {
  const parts = [
    movie.imdb_rating === null
      ? undefined
      : `IMDb ${ONE_DECIMAL.format(movie.imdb_rating)}`,
    movie.tmdb_rating === null
      ? undefined
      : `TMDB ${ONE_DECIMAL.format(movie.tmdb_rating)}`,
    movie.metacritic_score === null
      ? undefined
      : `Metacritic ${movie.metacritic_score}`,
    movie.rt_score === null ? undefined : `Rotten Tomatoes ${movie.rt_score}%`,
  ];
  return parts.filter((part) => part !== undefined).join(' · ');
}

/** What the card shows for each state of the data. */
function CardBody({
  state,
}: Readonly<{ state: ViewState<MovieCard> }>): ReactElement {
  if (state.phase === 'failed') {
    return <p>{state.message}</p>;
  }
  if (state.phase !== 'ready') {
    return <p>Loading the movie…</p>;
  }
  const movie = state.data;
  return (
    <article className="movie-card">
      {movie.poster_url ? (
        <img src={movie.poster_url} alt={movie.title} />
      ) : (
        <div aria-hidden="true" />
      )}
      <div>
        <h1>{movie.title}</h1>
        <p className="facts">
          {movie.year ?? 'Unknown year'} · {movie.genres.join(', ')}
          {movie.runtime ? ` · ${movie.runtime} min` : ''}
        </p>
        <p className="facts">{ratingsOf(movie)}</p>
        <p className="facts">
          Score {ONE_DECIMAL.format(movie.score)} · tier {movie.tier}
        </p>
        {movie.director ? <p>Director: {movie.director}</p> : null}
        {movie.cast.length > 0 ? <p>Cast: {movie.cast.join(', ')}</p> : null}
      </div>
    </article>
  );
}

/** The View: connects to the host and draws one movie. */
export function View(): ReactElement {
  const { state } = useWidgetData('scenery-movie-card', isMovieCard);
  return (
    <>
      <style>{STYLES}</style>
      <style>{CARD_STYLES}</style>
      <CardBody state={state} />
    </>
  );
}

/* eslint-enable tailwindcss/no-custom-classname -- the classes above are defined in this file. */
