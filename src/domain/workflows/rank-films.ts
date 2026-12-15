/**
 * @packageDocumentation
 *
 * Ranks every film with one scorer: builds the feature rows from the films and
 * the owner's answers, has the runner train and score them, and keeps the
 * scores. With too few answers it does nothing.
 */

import { FilmFeatures, TrainingRule } from '@/domain/scoring';
import type { RankingsService } from '@/domain/modules/rankings';
import type { RankingData } from '@/lib/ranking';
import type { ScorerId, ScoringFilm, ScoringPerson } from '@/domain/scoring';

/** What a ranking reads about films. */
export interface RankingFilms {
  films(): Promise<readonly ScoringFilm[]>;
  people(): Promise<readonly ScoringPerson[]>;
}

/** Where a scorer actually runs: the container. */
export interface RankingRunner {
  /** One score per candidate, in order. */
  run(scorer: ScorerId, data: RankingData): Promise<readonly number[]>;
}

/** Scores all films and records the result. */
export class RankFilms {
  /** Scores from the films and answers, through the runner. */
  public constructor(
    private readonly rankings: RankingsService,
    private readonly source: RankingFilms,
    private readonly runner: RankingRunner,
  ) {}

  /**
   * @param scorer - Which scorer to run.
   * @param now - What film ages are measured from.
   * @returns How many films were scored; 0 when there is too little to learn from.
   */
  public async run(scorer: ScorerId, now: Date): Promise<number> {
    const [answers, films] = await Promise.all([
      this.rankings.answers(),
      this.source.films(),
    ]);
    const known = new Set(films.map((film) => film.imdbId));
    const labelled = [...answers.keys()].filter((id) => known.has(id));
    const labels = labelled.map((id) => answers.get(id)!);
    if (!new TrainingRule().allows(labels)) {
      return 0;
    }
    const features = new FilmFeatures(films, await this.source.people(), now);
    const all = films.map((film) => film.imdbId);
    const scores = await this.runner.run(scorer, {
      rows: features.matrix(labelled, answers),
      labels,
      candidates: features.matrix(all, answers),
    });
    if (scores.length !== all.length) {
      throw new Error(
        `${scorer} returned ${scores.length} scores for ${all.length} films`,
      );
    }
    await this.rankings.record(
      scorer,
      all.map((imdbId, index) => ({ imdbId, score: scores[index]! })),
    );
    return all.length;
  }
}
