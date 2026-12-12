/**
 * One operation, as `POST /api/operations` left it.
 *
 *   GET /api/operations/:id → 200 (404 when there is no such operation, 401
 *   without the operator token). The logic lives in the controller
 *   (`../_controller`).
 */

import { operationsItem } from '../_controller';

export const dynamic = 'force-dynamic';

export const { GET } = operationsItem.handlers();
