/**
 * @packageDocumentation
 *
 * When there is enough to learn from.
 */

/** A model trained on fewer answers than these only repeats noise. */
const MINIMUM = { answers: 20, wanted: 5, unwanted: 5 };

/** The answer that means "want". */
const WANT = 2;

/** Says whether a set of answers can train a scorer. */
export class TrainingRule {
  /**
   * @param labels - The answers, 2 for want, 1 for maybe, 0 for skip.
   * @returns True with 20 answers or more, at least 5 of them "want" and at
   * least 5 not.
   */
  public allows(labels: readonly number[]): boolean {
    const wanted = labels.filter((label) => label === WANT).length;
    return (
      labels.length >= MINIMUM.answers &&
      wanted >= MINIMUM.wanted &&
      labels.length - wanted >= MINIMUM.unwanted
    );
  }
}
