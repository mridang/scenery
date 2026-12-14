/**
 * @packageDocumentation
 *
 * What the movie tools reach for when they are called.
 */

import type { ReadCatalog } from '@/domain/workflows';

/** The services a tool call runs with. */
export interface ToolContext {
  /** Reads the movie catalogue. */
  readonly catalog: ReadCatalog;
}
