/**
 * @packageDocumentation
 *
 * The `structuredContent` contracts of the movie tools, shared by the server
 * (which builds them) and the MCP Apps views (which draw them).
 */

/** One movie as the tools and the views show it. */
export interface MovieCard {
  readonly imdb_id: string;
  readonly title: string;
  readonly year: number | null;
  /** The poster, sized for the views, or null when TMDB has none. */
  readonly poster_url: string | null;
  readonly genres: readonly string[];
  readonly cast: readonly string[];
  readonly director: string | null;
  /** The score the site ranks by. */
  readonly score: number;
  /** The site's tier letter: A, B, C or ?. */
  readonly tier: string;
  readonly talent_score: number | null;
  readonly release_date: string | null;
  readonly first_posted_at: string | null;
  readonly runtime: number | null;
  readonly language: string | null;
  readonly tmdb_rating: number | null;
  readonly imdb_rating: number | null;
  readonly metacritic_score: number | null;
  readonly rt_score: number | null;
  /** The page on the site for this movie. */
  readonly link: string;
}

/** The payload `list_movies` returns as `structuredContent` for the poster grid. */
export interface MovieListData {
  readonly movies: readonly MovieCard[];
  /** How many movies matched before the limit was applied. */
  readonly matched: number;
  /** The site's home page. */
  readonly link: string;
}

/** What the movie tools return as structured content. */
export type MovieToolContent = MovieListData | MovieCard;
