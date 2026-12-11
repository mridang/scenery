import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';

import { GET } from '@/app/api/push/configuration/route';
import { APP_MIGRATIONS } from '../../../../helpers/db/migrations';
import {
  installCloudflareContext,
  sqliteD1,
} from '../../../../helpers/db/sqlite-d1';

let restore: () => void;

beforeEach(() => {
  restore = installCloudflareContext(sqliteD1(...APP_MIGRATIONS).d1, {
    VAPID_PUBLIC_KEY: 'pub-key',
  });
});

afterEach(() => restore());

describe('GET /api/push/configuration', () => {
  it('answers the VAPID public key, cacheable', async () => {
    const res = GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ vapid_public_key: 'pub-key' });
    expect(res.headers.get('cache-control')).toBe('public, max-age=3600');
  });
});
