/**
 * `PUT` and `DELETE /api/movies/{id}/answer`: the owner's answer on a film. The
 * logic lives in the controller (`./_controller`).
 */

import { movieAnswer } from './_controller';

export const dynamic = 'force-dynamic';

export const { PUT, DELETE } = movieAnswer.handlers();
