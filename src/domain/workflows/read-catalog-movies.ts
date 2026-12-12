/**
 * @packageDocumentation
 *
 * The movie list of the catalog: one SQL statement that gathers each movie's
 * base row, scores and tiers it, and orders it for the page, the RSS feed and
 * the plan view. The scoring expressions come from {@link CatalogScoreSql}.
 */

import { sql } from 'drizzle-orm';

import { CatalogScoreSql } from './catalog-score-sql';
import { BUDGET_BYTES } from './catalog-types';
import type { ScoredRow } from './catalog-types';
import type { SQL } from 'drizzle-orm';
import type { Database } from '@/domain/db/client';

/**
 * Loads the scored, ordered movie list in one query. The statement is the
 * catalog's read model for movies: it keeps the join over the movie, TMDB,
 * torrent and release tables in one place so the page and the feed cannot
 * drift apart.
 * @public
 */
export class CatalogMovies {
  private readonly scoring = new CatalogScoreSql();

  /**
   * @param db - The D1 database the catalog is read from.
   */
  public constructor(private readonly db: Database) {}

  /**
   * Load movies for a view, fully scored and ordered in SQL.
   *
   * Everything the old in-memory pass did now happens in the database:
   * the Bayesian-weighted composite {@link ScoredRow.score | score}
   * (D1's SQLite authorises `log`, `ln` and `exp`, so the formula ports
   * verbatim), the download {@link ScoredRow.tier | tier}, the matched
   * prestige-studio ids, and — in plan view — the running storage total
   * (a `SUM(...) OVER (...)` window) plus a 1 TB
   * {@link ScoredRow.fits | fits} flag.
   *
   * - `sort='date'` → most-recently-posted first (the default).
   * - `sort='score'` → highest composite score first.
   * - `view='plan'` → restrict to rows with a measured torrent size and
   *   carry the cumulative byte cost.
   *
   * Capped at 500 rows. Language `'all'` skips the language filter.
   */
  public async loadMovies(
    lang: string,
    sort: string,
    view: string,
  ): Promise<ScoredRow[]> {
    const langClause =
      lang === 'all' ? sql`` : sql`WHERE t.original_language = ${lang}`;
    const budget = sql.raw(String(BUDGET_BYTES));

    const orderExpr: SQL =
      sort === 'score'
        ? sql`score DESC`
        : sql`first_posted_at DESC, first_post_id DESC`;
    const planWhere = view === 'plan' ? sql`WHERE best_size_bytes > 0` : sql``;

    return this.db.all<ScoredRow>(sql`
      WITH base AS MATERIALIZED (
        SELECT
        m.imdb_id                                  AS imdb_id,
        t.tmdb_id                                  AS tmdb_id,
        t.status                                   AS tmdb_status,
        t.title                                    AS tmdb_title,
        t.release_year                             AS tmdb_year,
        t.release_date                             AS release_date,
        t.genre_ids                                AS tmdb_genre_ids,
        t.poster_path                              AS poster_path,
        t.backdrop_path                            AS backdrop_path,
        t.vote_average                             AS vote_average,
        t.vote_count                               AS vote_count,
        t.popularity                               AS popularity,
        t.runtime                                  AS runtime,
        t.budget                                   AS budget,
        t.imdb_rating                              AS imdb_rating,
        t.imdb_votes                               AS imdb_votes,
        t.metacritic_score                         AS metacritic_score,
        t.rt_score                                 AS rt_score,
        t.talent_score                             AS talent_score,
        t.original_language                        AS original_language,
        t.director                                 AS director,
        t.top_cast                                 AS top_cast,
        t.production_companies                     AS production_companies,
        m.first_seen_at                            AS first_seen_at,
        tl.status                                  AS torrent_status,
        (SELECT COUNT(*) FROM torrents tr
           WHERE tr.imdb_id = m.imdb_id)           AS torrent_count,
        bt.info_hash                               AS best_info_hash,
        bt.title                                   AS best_torrent_title,
        bt.source                                  AS best_source,
        bt.size_bytes                              AS best_size_bytes,
        bt.seeders                                 AS best_seeders,
        bt.quality                                 AS best_quality,
        COALESCE(rel.release_count, 0)             AS release_count,
        lr.title                                   AS latest_release_title,
        COALESCE(lr.posted_at, lr.first_seen_at)   AS latest_release_at,
        rel.first_posted_at                        AS first_posted_at,
        -- Monotonic WordPress post id of the first appearance, used only to
        -- break same-day ties so recent-first ordering stays stable.
        rel.first_post_id                          AS first_post_id
      FROM movies m
      LEFT JOIN tmdb_movies t ON t.imdb_id = m.imdb_id
      LEFT JOIN torrent_lookups tl ON tl.imdb_id = m.imdb_id
      -- The movie's best torrent, picked once (one read of its torrents) rather
      -- than once per column. Same ordering as before: size band, seeders, then
      -- closeness to 5 GB.
      LEFT JOIN torrents bt ON bt.id = (
        SELECT tr.id FROM torrents tr
         WHERE tr.imdb_id = m.imdb_id
         ORDER BY (CASE WHEN tr.size_bytes BETWEEN 3000000000 AND 7000000000 THEN 0
                       WHEN tr.size_bytes BETWEEN 2000000000 AND 10000000000 THEN 1
                       ELSE 2 END),
                  -COALESCE(tr.seeders, 0),
                  ABS(COALESCE(tr.size_bytes, 0) - 5000000000)
         LIMIT 1)
      -- Release counts and first appearance, aggregated once for every movie
      -- instead of one correlated probe per column.
      LEFT JOIN (
        SELECT r.imdb_id                                       AS imdb_id,
               COUNT(*)                                        AS release_count,
               MIN(COALESCE(r.posted_at, r.first_seen_at))     AS first_posted_at,
               MIN(CAST(r.external_id AS INTEGER))             AS first_post_id
          FROM releases r
         GROUP BY r.imdb_id) rel ON rel.imdb_id = m.imdb_id
      -- The newest release of each movie, read through one id lookup.
      LEFT JOIN releases lr ON lr.id = (
        SELECT r.id FROM releases r
         WHERE r.imdb_id = m.imdb_id
         ORDER BY COALESCE(r.posted_at, r.first_seen_at) DESC
         LIMIT 1)
      ${langClause}
      ),
      centroid AS (
        SELECT COALESCE(AVG(vote_average), 6.0) AS c
          FROM base
         WHERE vote_average IS NOT NULL AND vote_count >= 5
      ),
      scored AS (
        SELECT b.*, ${this.scoring.score()} AS score, ${this.scoring.tier()} AS tier,
               ${this.scoring.prestigeIds()} AS prestige_ids
          FROM base b
      ),
      windowed AS (
        SELECT scored.*,
               SUM(COALESCE(best_size_bytes, 0)) OVER (
                 ORDER BY ${orderExpr}
                 ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
               ) AS cum_size_bytes
          FROM scored
          ${planWhere}
      )
      SELECT windowed.*,
             CASE WHEN cum_size_bytes <= ${budget} THEN 1 ELSE 0 END AS fits
        FROM windowed
       ORDER BY ${orderExpr}
       LIMIT 500
    `);
  }
}
