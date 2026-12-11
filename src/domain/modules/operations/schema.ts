/**
 * @packageDocumentation
 *
 * The table the operations module owns: the operator's log of runs.
 */

import { sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { OPERATION_STATUSES, OPERATION_TYPES } from './model';

/**
 * One run of an operator operation. `parameters` and `result` are JSON text;
 * the timestamps are RFC 3339.
 */
export const operations = sqliteTable('operations', {
  id: text('id').primaryKey(),
  type: text('type', { enum: OPERATION_TYPES }).notNull(),
  status: text('status', { enum: OPERATION_STATUSES }).notNull(),
  parameters: text('parameters').notNull(),
  result: text('result'),
  created_at: text('created_at').notNull(),
  finished_at: text('finished_at'),
});
