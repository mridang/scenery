/**
 * @packageDocumentation
 *
 * The table the push module owns: the Web Push subscriptions.
 */

import { sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

/**
 * One Web Push subscription per browser that opted in to the daily
 * notification, keyed by its push endpoint. Removed when the endpoint answers
 * 410 Gone.
 */
export const pushSubscriptions = sqliteTable(
  'push_subscriptions',
  {
    endpoint: text('endpoint').primaryKey(),
    p256dh: text('p256dh').notNull(),
    auth: text('auth').notNull(),
    created_at: text('created_at').notNull(),
    last_sent_at: text('last_sent_at'),

    /**
     * Hex SHA-256 of the endpoint (the id the API exposes). Null on rows made
     * before it was stored; `PushSubscriptionRepository.removeById` fills it.
     */
    id: text('id'),
  },
  (table) => [uniqueIndex('push_subscriptions_id_idx').on(table.id)],
);
