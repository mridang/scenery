/**
 * @packageDocumentation
 *
 * Turns a scored catalogue row into the {@link MovieCard} the tools return.
 */

import { imageSrc } from '@/domain/images';
import { SITE_URL } from '@/domain/site';
import type { ScoredMovie } from '@/domain/workflows';
import type { MovieCard } from './movie-types';

/** The poster width the views draw at, in pixels. */
const POSTER_WIDTH = 342;

/**
 * The absolute address of a TMDB poster, through the site's image proxy.
 *
 * @param path - the poster path TMDB gives
 * @returns the address the views load
 */
function posterSrc(path: string): string {
  const original = `https://image.tmdb.org/t/p/original${path}`;
  return new URL(imageSrc(original, POSTER_WIDTH), SITE_URL).href;
}

/** Builds the cards the movie tools return. */
export class MovieCards {
  /**
   * Make a card from one scored movie.
   *
   * @param movie - the scored row from the catalogue
   * @returns the card
   */
  public card(movie: Readonly<ScoredMovie>): MovieCard {
    const row = movie.row;
    return {
      imdb_id: row.imdb_id,
      title: row.tmdb_title ?? row.latest_release_title ?? row.imdb_id,
      year: row.tmdb_year,
      poster_url: row.poster_path ? posterSrc(row.poster_path) : null,
      genres: movie.genres,
      cast: movie.cast,
      director: row.director,
      score: movie.score,
      tier: movie.tier,
      talent_score: row.talent_score,
      release_date: row.release_date,
      first_posted_at: row.first_posted_at,
      runtime: row.runtime,
      language: row.original_language,
      tmdb_rating: row.vote_average,
      imdb_rating: row.imdb_rating,
      metacritic_score: row.metacritic_score,
      rt_score: row.rt_score,
      link: `${SITE_URL}/?q=${encodeURIComponent(row.imdb_id)}`,
    };
  }
}
