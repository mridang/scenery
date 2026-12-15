/**
 * @packageDocumentation
 *
 * Tests for `PUT` and `DELETE /api/movies/{id}/answer` with the owner's cookie.
 */

import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';

import { DELETE, PUT } from '@/app/api/movies/[id]/answer/route';
import { OwnerSession } from '@/app/auth/_owner';
import { APP_MIGRATIONS } from '../../../../../helpers/db/migrations';
import {
  installCloudflareContext,
  sqliteD1,
} from '../../../../../helpers/db/sqlite-d1';
import type { DatabaseSync } from 'node:sqlite';

let raw: DatabaseSync;
let restore: () => void;
let cookie: string;

beforeEach(async () => {
  const made = sqliteD1(...APP_MIGRATIONS);
  raw = made.raw;
  raw.exec(`INSERT INTO movies (imdb_id, first_seen_at, last_seen_at)
            VALUES ('tt1', '2026', '2026')`);
  restore = installCloudflareContext(made.d1, { CRON_SECRET: 's3cret' });
  const issued = await new OwnerSession('s3cret').cookie();
  cookie = issued.slice(0, issued.indexOf(';'));
});

afterEach(() => restore());

const route = (id = 'tt1') => ({ params: Promise.resolve({ id }) });

const request = (
  method: string,
  headers: Record<string, string>,
  value?: string,
): Request =>
  new Request('https://app.test/api/movies/tt1/answer', {
    method,
    headers: { 'content-type': 'application/json', ...headers },
    ...(value === undefined ? {} : { body: JSON.stringify({ value }) }),
  });

const answers = (): unknown[] =>
  raw
    .prepare(
      'SELECT answer FROM answer_events WHERE id IN (SELECT MAX(id) FROM answer_events GROUP BY imdb_id) AND answer IS NOT NULL',
    )
    .all()
    .map((row) => row['answer']);

describe('/api/movies/{id}/answer', () => {
  it('sets an answer for the owner', async () => {
    const response = await PUT(request('PUT', { cookie }, 'want'), route());

    expect([response.status, answers()]).toEqual([204, [2]]);
  });

  it('takes it back', async () => {
    await PUT(request('PUT', { cookie }, 'skip'), route());

    const response = await DELETE(request('DELETE', { cookie }), route());

    expect([response.status, answers()]).toEqual([204, []]);
  });

  it('refuses anyone else and stores nothing', async () => {
    const response = await PUT(request('PUT', {}, 'want'), route());

    expect([response.status, answers()]).toEqual([401, []]);
  });

  it('does not know a film with a malformed id', async () => {
    const response = await PUT(
      request('PUT', { cookie }, 'want'),
      route('nope'),
    );

    expect(response.status).toBe(404);
  });
});
