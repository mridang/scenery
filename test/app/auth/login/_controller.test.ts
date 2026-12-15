/**
 * @packageDocumentation
 *
 * Tests for `_controller`.
 */

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';

import { signIn as post, signInForm } from '@/app/auth/login/_controller';
import { APP_MIGRATIONS } from '../../../helpers/db/migrations';
import {
  installCloudflareContext,
  sqliteD1,
} from '../../../helpers/db/sqlite-d1';

let restore: () => void;

beforeEach(() => {
  restore = installCloudflareContext(sqliteD1(...APP_MIGRATIONS).d1, {
    CRON_SECRET: 's3cret',
  });
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  restore();
  jest.restoreAllMocks();
});

const signIn = async (body: string): Promise<Response> =>
  post(
    new Request('https://app.test/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body,
    }),
  );

describe('/auth/login', () => {
  it('shows a form', async () => {
    expect(await signInForm().text()).toContain('action="/auth/login"');
  });

  it('signs the owner in and sends them home', async () => {
    const response = await signIn('token=s3cret');

    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe('/');
    expect(response.headers.get('set-cookie')).toContain('scenery_owner=');
  });

  it.each(['token=wrong', ''])('refuses %j with no cookie', async (body) => {
    const response = await signIn(body);

    expect(response.status).toBe(401);
    expect(response.headers.get('set-cookie')).toBeNull();
  });
});
