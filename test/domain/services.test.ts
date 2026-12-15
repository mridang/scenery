import { describe, expect, it } from '@jest/globals';

import { databaseFrom } from '@/domain/db/client';
import { servicesFor } from '@/domain/services';
import { APP_MIGRATIONS } from '../helpers/db/migrations';
import { sqliteD1 } from '../helpers/db/sqlite-d1';

// eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion -- an env with no keys is the point of the test
const NO_KEYS = {} as CloudflareEnv;

const build = (): ReturnType<typeof servicesFor> =>
  servicesFor(NO_KEYS, databaseFrom(sqliteD1(...APP_MIGRATIONS).d1));

describe('servicesFor', () => {
  it('builds a service only when it is read, so missing keys do not break the others', () => {
    const services = build();

    expect(services.operations).toBeDefined();
    expect(services.push).toBeDefined();
    expect(services.movies).toBeDefined();
    expect(services.rankings).toBeDefined();
  });

  it('refuses to build a client whose API key is missing', () => {
    expect(() => build().tmdb).toThrow();
  });
});
