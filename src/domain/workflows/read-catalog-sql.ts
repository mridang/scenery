/**
 * @packageDocumentation
 *
 * The SQL behind the catalog read model. This file is the one entry point:
 * it composes the movie list ({@link CatalogMovies}) and the counts and
 * timestamps ({@link CatalogCounts}) so callers keep one class to depend on.
 * The queries themselves are unchanged from when the catalog had its own
 * package.
 */

import { CatalogCounts } from './read-catalog-counts';
import { CatalogMovies } from './read-catalog-movies';
import type {
  CatalogStats,
  LangCount,
  LastUpdate,
  ScoredRow,
} from './catalog-types';
import type { Database } from '@/domain/db/client';

/**
 * Read-only access to the catalog tables. Every SQL query the UI
 * touches lives in the catalog query files, so consumers (page.tsx,
 * feed.xml/route.ts, Workflow status endpoints) never see raw SQL.
 * @public
 */
export class CatalogQueries {
  private readonly movies: CatalogMovies;
  private readonly counts: CatalogCounts;

  /**
   * @param db - The D1 database both read models query.
   */
  public constructor(db: Database) {
    this.movies = new CatalogMovies(db);
    this.counts = new CatalogCounts(db);
  }

  /**
   * Load movies for a view, fully scored and ordered in SQL. See
   * {@link CatalogMovies.loadMovies} for the ordering, the plan view and the
   * 500-row cap.
   */
  public async loadMovies(
    lang: string,
    sort: string,
    view: string,
  ): Promise<ScoredRow[]> {
    return this.movies.loadMovies(lang, sort, view);
  }

  /** Counts the catalog's movies per original language. See {@link CatalogCounts.loadLanguageCounts}. */
  public async loadLanguageCounts(): Promise<LangCount[]> {
    return this.counts.loadLanguageCounts();
  }

  /** Maps every TMDB genre id to its name. See {@link CatalogCounts.loadGenres}. */
  public async loadGenres(): Promise<Map<number, string>> {
    return this.counts.loadGenres();
  }

  /** The header counters. See {@link CatalogCounts.loadStats}. */
  public async loadStats(): Promise<CatalogStats> {
    return this.counts.loadStats();
  }

  /** When each pipeline stage last ran. See {@link CatalogCounts.loadLastUpdate}. */
  public async loadLastUpdate(): Promise<LastUpdate> {
    return this.counts.loadLastUpdate();
  }
}
