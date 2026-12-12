/**
 * @packageDocumentation
 *
 * The list of prestige studios the catalog scoring rewards, shared by the SQL scoring query and the badges the view shows.
 */

import { z } from 'zod';

/** The display name of each prestige studio, by TMDB production-company id. */
interface PrestigeNames {
  readonly [studioId: number]: string;
}

/**
 * Prestige-studio recognition. The catalog query awards a scoring bonus
 * and an 'A' tier to movies from these studios, and the UI shows their
 * names as badges. The TMDB production-company id is the key.
 *
 * This is the single source of truth for both halves: the SQL scoring
 * query reads {@link PRESTIGE_IDS} for its `IN (...)` membership test,
 * and the view layer reads {@link PRESTIGE_LABELS} to turn the ids a row
 * matched back into display names.
 * @public
 */
export const PRESTIGE_LABELS: PrestigeNames = {
  178: 'Netflix',
  152_952: 'Apple TV+',
  192_828: 'Apple TV+',
  420: 'Marvel',
  3268: 'HBO',
  7429: 'HBO',
  41_077: 'A24',
  20_580: 'Amazon MGM',
  210_099: 'Amazon MGM',
  127_928: 'Searchlight',
  7637: 'Annapurna',
  10_146: 'Focus',
  90_733: 'NEON',
  81: 'Plan B',
  2575: 'Disney',
  6194: 'Warner Bros',
  33: 'Universal',
  4: 'Paramount',
  21: 'Metro-Goldwyn-Mayer',
  1632: 'Lionsgate',
};

/** Every recognised prestige-studio id, for the SQL membership test. */
export const PRESTIGE_IDS: readonly number[] =
  Object.keys(PRESTIGE_LABELS).map(Number);

/**
 * Turns the studio ids a catalog row matched into the prestige labels shown
 * on its card, so the SQL stays numeric and the display names live here.
 */
export class PrestigeLabels {
  /**
   * Map the prestige-studio ids a row matched (a JSON array string the
   * catalog query produced via `json_group_array`, e.g. `"[210099,3268]"`)
   * to their distinct display labels. Returns `[]` for null / empty /
   * unparseable input. Two ids that share a label (HBO is 3268 and 7429)
   * collapse to one.
   */
  labelsForPrestigeIds(json: string | null): string[] {
    if (json === null) {
      return [];
    }
    const ids = ((): readonly number[] => {
      try {
        const parsed = z.array(z.number()).safeParse(JSON.parse(json));
        return parsed.success ? parsed.data : [];
      } catch {
        return [];
      }
    })();
    const labels = ids.flatMap((id) => {
      const label = PRESTIGE_LABELS[id];
      return label === undefined ? [] : [label];
    });
    return [...new Set(labels)];
  }
}
