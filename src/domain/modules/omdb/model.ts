/**
 * @packageDocumentation
 *
 * What the omdb module knows: the shape of OMDb's answer with its scores
 * already turned into numbers, and how an answer is read as found, not found
 * or error. The HTTP adapter imports the schema so it validates exactly what
 * the module expects.
 */

import { z } from 'zod';

import type { ApiModel, Result } from '@/domain/http/client';

/** The four scores kept from OMDb, already turned into numbers (null when OMDb has none). */
export interface OmdbRatings {
  readonly imdb_rating: number | null;
  readonly imdb_votes: number | null;
  readonly metacritic_score: number | null;
  readonly rt_score: number | null;
}

/**
 * Turns the strings OMDb uses for scores into numbers. It exists so the
 * response schema stays a single expression and the "N/A" handling lives in
 * one place.
 */
export class OmdbScores {
  /**
   * Parses a decimal score such as "8.5".
   * @returns The number, or null for "N/A", a missing value or garbage.
   */
  public static float(input: string | undefined): number | null {
    if (input === undefined || input === 'N/A') {
      return null;
    }
    const value = Number.parseFloat(input);
    return Number.isFinite(value) ? value : null;
  }

  /**
   * Parses a whole-number score after stripping everything but digits and
   * minus signs, so "1,234" and "85%" both work.
   * @returns The integer, or null for "N/A", a missing value or garbage.
   */
  public static int(input: string | undefined): number | null {
    if (input === undefined || input === 'N/A') {
      return null;
    }
    const value = Number.parseInt(input.replaceAll(/[^0-9-]/gu, ''), 10);
    return Number.isFinite(value) ? value : null;
  }
}

/**
 * OMDb's `?i=` response with its stringly-typed scores coerced to numbers, so
 * neither the adapter nor the service sees "8.5", "1,234", "85%" or "N/A".
 */
export const OmdbResponseSchema = z
  .object({
    Response: z.string().optional(),
    Error: z.string().optional(),
    imdbRating: z.string().optional(),
    imdbVotes: z.string().optional(),
    Metascore: z.string().optional(),
    Ratings: z
      .array(z.object({ Source: z.string(), Value: z.string() }))
      .optional(),
  })
  .transform((body) => ({
    response: body.Response,
    error: body.Error ?? null,
    ratings: {
      imdb_rating: OmdbScores.float(body.imdbRating),
      imdb_votes: OmdbScores.int(body.imdbVotes),
      metacritic_score: OmdbScores.int(body.Metascore),
      rt_score: OmdbScores.int(
        body.Ratings?.find((entry) => entry.Source === 'Rotten Tomatoes')
          ?.Value,
      ),
    } satisfies OmdbRatings,
  }));

/** A parsed {@link OmdbResponseSchema}. */
export type OmdbResponse = z.infer<typeof OmdbResponseSchema> & ApiModel;

/** How one OMDb lookup ended. */
export type OmdbStatus = 'found' | 'not_found' | 'error';

/** One OMDb lookup outcome as the ratings store persists it. */
export interface OmdbEnrichResult {
  readonly status: OmdbStatus;
  readonly ratings: OmdbRatings | null;
  readonly raw: string;
  readonly error: string | null;
}

/** The outcome of an OMDb sweep: how many films were tried and how each ended. */
export interface OmdbSweepResult {
  readonly scanned: number;
  readonly found: number;
  readonly notFound: number;
  readonly errored: number;
}

/** Reads OMDb's answer for one film. */
export class OmdbOutcome {
  /**
   * Decides how an OMDb call ended. OMDb answers 200 with `Response: "False"`
   * for unknown films, so that counts as not found rather than an error.
   * @param result - The adapter's result for one imdb id.
   * @returns The outcome to persist, carrying the raw body either way.
   */
  public static from(result: Result<OmdbResponse>): OmdbEnrichResult {
    if (!result.ok) {
      return {
        status: 'error',
        ratings: null,
        raw: result.raw,
        error: result.error,
      };
    }
    if (result.value.response === 'False') {
      return {
        status: 'not_found',
        ratings: null,
        raw: result.raw,
        error: result.value.error,
      };
    }
    return {
      status: 'found',
      ratings: result.value.ratings,
      raw: result.raw,
      error: null,
    };
  }
}
