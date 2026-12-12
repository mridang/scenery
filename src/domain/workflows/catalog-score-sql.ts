/**
 * @packageDocumentation
 *
 * The SQL fragments that score and tier a movie in the catalog query: the
 * Bayesian rating, the composite score, the download tier and the matched
 * prestige studios. Each is a drizzle `sql` fragment, so the catalog query
 * embeds them verbatim and the statement it sends is unchanged.
 */

import { sql } from 'drizzle-orm';

import { PRESTIGE_IDS } from './catalog-prestige';
import type { SQL } from 'drizzle-orm';

/** Bayesian minimum-vote threshold (M) used to weight ratings. */
const VOTE_PRIOR = 50;
/** Half-life of the recency boost, in days. */
const RECENCY_HALF_LIFE_DAYS = 180;
/** Maximum points the recency boost can contribute. */
const RECENCY_MAX_PTS = 20;

/** {@link VOTE_PRIOR} as SQL, inlined as a literal rather than bound. */
const votePrior = sql.raw(String(VOTE_PRIOR));
/** {@link RECENCY_HALF_LIFE_DAYS} as SQL, inlined as a literal. */
const halfLife = sql.raw(String(RECENCY_HALF_LIFE_DAYS));
/** {@link RECENCY_MAX_PTS} as SQL, inlined as a literal. */
const maxPts = sql.raw(String(RECENCY_MAX_PTS));
/** The prestige-studio ids as a SQL `IN (...)` list, inlined as literals. */
const prestigeList = sql.raw(PRESTIGE_IDS.join(', '));

/**
 * The scoring, tier and prestige expressions of the catalog query, one method
 * per expression. They refer to the `b` alias of the base rows and to the
 * `centroid` CTE, so they are only valid inside the catalog query, which
 * defines both.
 *
 * Methods return fragments rather than running anything: the catalog query
 * composes them, and a fragment can be reused in several places in one
 * statement.
 * @public
 */
export class CatalogScoreSql {
  /**
   * The Bayesian-weighted rating of a movie: its TMDB average pulled toward the
   * catalog mean (`centroid`) by how few votes it has, so a title with three
   * votes cannot top the list on one good score. Null when TMDB has no rating.
   * The tier expression reads it.
   */
  public weighted(): SQL {
    return sql`
      (CASE
              WHEN b.vote_average IS NULL OR b.vote_count IS NULL THEN NULL
              ELSE (b.vote_count * 1.0 / (b.vote_count + ${votePrior}.0)) * b.vote_average
                   + (${votePrior}.0 / (b.vote_count + ${votePrior}.0)) * (SELECT c FROM centroid)
            END)
    `;
  }

  /**
   * True when the movie's production companies include a prestige studio. A
   * movie with no company list is false, so the result is never unknown.
   */
  public hasPrestige(): SQL {
    return sql`
      (b.production_companies IS NOT NULL AND EXISTS (
            SELECT 1 FROM json_each(b.production_companies) je
             WHERE CAST(json_extract(je.value, '$.id') AS INTEGER) IN (${prestigeList})))
    `;
  }

  /**
   * The composite score, which is 0 for a movie TMDB has not found. It adds the
   * weighted rating scaled by vote volume, the talent score capped at 8, the
   * budget on a log scale, a 10-point prestige bonus and a recency boost that
   * halves every 180 days. Callers sort on it, so it stays a plain number.
   */
  public score(): SQL {
    return sql`
      (CASE
              WHEN b.tmdb_status != 'found' OR b.tmdb_status IS NULL THEN 0.0
              ELSE (
                ((COALESCE(b.vote_count, 0) * 1.0 / (COALESCE(b.vote_count, 0) + ${votePrior}.0)) * COALESCE(b.vote_average, 0)
                  + (${votePrior}.0 / (COALESCE(b.vote_count, 0) + ${votePrior}.0)) * (SELECT c FROM centroid))
                  * 5 * MIN(1.0, log(COALESCE(b.vote_count, 0) + 1) / 2.0)
                + MIN(COALESCE(b.talent_score, 0), 8.0) * 4
                + (CASE WHEN COALESCE(b.budget, 0) / 1000000.0 > 0
                        THEN log(COALESCE(b.budget, 0) / 1000000.0 + 1) * 8 ELSE 0 END)
                + (CASE WHEN ${this.hasPrestige()} THEN 10 ELSE 0 END)
                + (CASE
                     WHEN b.first_posted_at IS NULL OR julianday(b.first_posted_at) IS NULL THEN 0
                     WHEN (julianday('now') - julianday(b.first_posted_at)) <= 0 THEN ${maxPts}.0
                     ELSE ${maxPts}.0 * exp(-(ln(2.0) * (julianday('now') - julianday(b.first_posted_at))) / ${halfLife}.0)
                   END)
              )
            END)
    `;
  }

  /**
   * The download tier of a movie: `?` when TMDB has no record or the movie has
   * almost no signal, `A` for prestige, large budgets, strong talent or a
   * well-rated, well-voted title, `C` for a poorly rated title with some votes
   * and little backing, and `B` otherwise.
   */
  public tier(): SQL {
    return sql`
      (CASE
              WHEN b.tmdb_status != 'found' OR b.tmdb_status IS NULL THEN '?'
              WHEN ${this.hasPrestige()} THEN 'A'
              WHEN COALESCE(b.budget, 0) >= 30000000 THEN 'A'
              WHEN COALESCE(b.talent_score, 0) >= 5.5 THEN 'A'
              WHEN ${this.weighted()} IS NOT NULL AND ${this.weighted()} >= 6.5 AND COALESCE(b.vote_count, 0) >= 100 THEN 'A'
              WHEN COALESCE(b.vote_count, 0) < 5 AND COALESCE(b.talent_score, 0) < 1 AND COALESCE(b.budget, 0) = 0 THEN '?'
              WHEN ${this.weighted()} IS NOT NULL AND ${this.weighted()} < 5.0 AND COALESCE(b.vote_count, 0) >= 30
                   AND COALESCE(b.talent_score, 0) < 2 AND COALESCE(b.budget, 0) < 5000000 THEN 'C'
              ELSE 'B'
            END)
    `;
  }

  /**
   * The prestige-studio ids a movie matched, as a JSON array of distinct ids
   * (`[]` when none match), or null when the movie has no production companies.
   * The page turns these ids back into studio names with `PrestigeLabels`.
   */
  public prestigeIds(): SQL {
    return sql`
      (CASE WHEN b.production_companies IS NULL THEN NULL ELSE (
              SELECT json_group_array(DISTINCT CAST(json_extract(je.value, '$.id') AS INTEGER))
                FROM json_each(b.production_companies) je
               WHERE CAST(json_extract(je.value, '$.id') AS INTEGER) IN (${prestigeList})) END)
    `;
  }
}
