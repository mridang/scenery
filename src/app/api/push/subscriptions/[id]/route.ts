/**
 * `DELETE /api/push/subscriptions/{id}`: forget a Web Push subscription. The
 * logic lives in the controller (`../_controller`).
 */

import { subscriptionsItem } from '../_controller';

export const dynamic = 'force-dynamic';

export const { DELETE } = subscriptionsItem.handlers();
