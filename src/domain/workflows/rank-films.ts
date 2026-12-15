/**
 * @packageDocumentation
 *
 * Ranks every film with one scorer: builds the feature rows from the films and
 * the owner's answers, has the runner train and score them, and adds the run
 * with its input and scores. With too few answers it does nothing.
 */

import { FilmFeatures, SCORER_SETTINGS, TrainingRule } from '@/domain/scoring';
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
  /** Scores from the films and answers, through the runner, as `version`. */
  public constructor(
    private readonly rankings: RankingsService,
    private readonly source: RankingFilms,
    private readonly runner: RankingRunner,
    private readonly version: string,
  ) {}

  /**
   * @param scorer - Which scorer to run.
   * @param now - What film ages are measured from.
   * @returns How many films were scored; 0 when there is too little to learn from.
   */
  public async run(scorer: ScorerId, now: Date): Promise<number> {
    const answersThrough = await this.rankings.lastAnswerId();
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
    const data: RankingData = {
      rows: features.matrix(labelled, answers),
      labels,
      candidates: features.matrix(all, answers),
    };
    const scores = await this.runner.run(scorer, data);
    if (scores.length !== all.length) {
      throw new Error(
        `${scorer} returned ${scores.length} scores for ${all.length} films`,
      );
    }
    await this.rankings.record(
      {
        scorer,
        version: this.version,
        settings: SCORER_SETTINGS[scorer],
        answersThrough,
        input: { labelled, films: all, ...data },
      },
      all.map((imdbId, index) => ({ imdbId, score: scores[index]! })),
    );
    return all.length;
  }
}
