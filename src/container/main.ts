/**
 * @packageDocumentation
 *
 * The container's entry point. A failed job exits non-zero, which the Worker
 * sees and retries.
 */

import { errorMessage, logError } from '../utils/log';
import { RankingJob } from './job';

// eslint-disable-next-line unicorn/prefer-top-level-await, promise/prefer-await-to-callbacks -- the bundle is CommonJS, which has no top-level await
new RankingJob(fetch).run().catch((error: unknown) => {
  logError({ event: 'ranking.job.failed', error: errorMessage(error) });
  // eslint-disable-next-line functional/immutable-data -- the exit status is how the Worker learns of the failure
  process.exitCode = 1;
});
