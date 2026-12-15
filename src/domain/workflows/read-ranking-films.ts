/**
 * @packageDocumentation
 *
 * Read model: the films and people a ranking is computed from, once a day. It
 * reads every film TMDB found (through `tmdb_movies_status_idx`) and every
 * person, because a ranking scores them all.
 */

import { sql } from 'drizzle-orm';
import { z } from 'zod';

import { PRESTIGE_IDS } from './catalog-prestige';
import type { Database } from '@/domain/db/client';
import type { ScoringFilm, ScoringPerson } from '@/domain/scoring';

const Ids = z.array(z.number());
const Companies = z.array(z.looseObject({ id: z.number() }));

/** The parts of a film the statement returns as stored JSON instead. */
type Parsed = Pick<
  ScoringFilm,
  'prestige' | 'genreIds' | 'castIds' | 'directorIds'
>;

/** A film as the statement returns it. */
interface FilmRow extends Omit<ScoringFilm, keyof Parsed> {
  readonly companies: string | null;
  readonly genres: string | null;
  readonly cast: string | null;
  readonly directors: string | null;
}

/** Reads what a ranking needs. */
export class ReadRankingFilms {
  /**
   * @param db - The D1 database.
   */
  public constructor(private readonly db: Database) {}

  /** Every film TMDB found, by IMDb id. */
  public async films(): Promise<ScoringFilm[]> {
    const rows = await this.db.all<FilmRow>(sql`
      SELECT imdb_id AS imdbId, vote_average AS voteAverage,
             vote_count AS voteCount, imdb_rating AS imdbRating,
             imdb_votes AS imdbVotes, rt_score AS rtScore,
             metacritic_score AS metacriticScore, budget, runtime, popularity,
             talent_score AS talentScore, release_date AS releaseDate,
             omdb_fetched_at AS omdbFetchedAt,
             original_language AS originalLanguage,
             production_companies AS companies, genre_ids AS genres,
             cast_ids AS "cast", director_ids AS directors
        FROM tmdb_movies
       WHERE status = 'found'
       ORDER BY imdb_id
    `);
    return rows.map(({ companies, genres, cast, directors, ...film }) => ({
      ...film,
      prestige: this.parse(Companies, companies).some((company) =>
        PRESTIGE_IDS.includes(company.id),
      ),
      genreIds: this.parse(Ids, genres),
      castIds: this.parse(Ids, cast),
      directorIds: this.parse(Ids, directors),
    }));
  }

  /** Every person looked up so far. */
  public async people(): Promise<ScoringPerson[]> {
    return this.db.all<ScoringPerson>(sql`
      SELECT id, popularity, prestige_score AS prestigeScore FROM tmdb_people
    `);
  }

  /** A stored JSON list, or an empty one when it is missing or broken. */
  private parse<T>(schema: z.ZodType<T[]>, raw: string | null): T[] {
    try {
      return schema.parse(JSON.parse(raw ?? '[]'));
    } catch {
      return [];
    }
  }
}
