/**
 * @packageDocumentation
 *
 * What the people module knows: the shape of a TMDB person response and how a
 * person's filmography becomes a prestige score. The HTTP adapter imports the
 * schema so it validates exactly what the module stores.
 */

import { z } from 'zod';

import type { ApiModel } from '@/domain/http/client';

/** The subset of `/person/{id}?append_to_response=movie_credits` that gets stored. */
export const TmdbPersonResponseSchema = z.object({
  id: z.number().optional(),
  name: z.string().optional(),
  popularity: z.number().optional(),
  known_for_department: z.string().optional(),
  movie_credits: z
    .object({
      cast: z
        .array(
          z.object({
            id: z.number().optional(),
            vote_count: z.number().optional(),
          }),
        )
        .optional(),
      crew: z
        .array(
          z.object({
            id: z.number().optional(),
            job: z.string().optional(),
            vote_count: z.number().optional(),
          }),
        )
        .optional(),
    })
    .optional(),
});

/** A parsed {@link TmdbPersonResponseSchema}. */
export type TmdbPersonResponse = z.infer<typeof TmdbPersonResponseSchema> &
  ApiModel;

/** How much a person's credits weigh, and how many credits there are. */
export interface PrestigeScore {
  readonly prestige: number;
  readonly totalCredits: number;
}

/** Scores a person from their TMDB filmography. */
export class Prestige {
  /**
   * Weighs a person by the votes on every film they acted in or directed, on a
   * log scale so a handful of blockbusters does not drown out a long career.
   * @param person - The person response with `movie_credits` appended.
   * @returns The log10 prestige and the number of cast plus directing credits.
   */
  public static of(person: TmdbPersonResponse): PrestigeScore {
    const cast = person.movie_credits?.cast ?? [];
    const crew = (person.movie_credits?.crew ?? []).filter(
      (credit) => credit.job === 'Director',
    );
    const totalVotes = [...cast, ...crew].reduce(
      (sum, credit) => sum + (credit.vote_count ?? 0),
      0,
    );
    return {
      prestige: Math.log10(totalVotes + 1),
      totalCredits: cast.length + crew.length,
    };
  }
}
