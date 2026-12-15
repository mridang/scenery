/**
 * @packageDocumentation
 *
 * The owner's answer on one film, built on `@/lib/api`. Only the owner may set
 * or take back an answer.
 */

import { z } from 'zod';

import { OwnerSession } from '@/app/auth/_owner';
import { services } from '@/domain/services';
import { Api, ApiError } from '@/lib/api';
import { appOrigins, runtime } from '@/lib/cloudflare';
import type { AnswerName } from '@/domain/modules/rankings';
import type { Parsed } from '@/lib/endpoint';

/** The film the path names. */
interface Target {
  readonly id: string;
}

const IMDB_ID = /^tt\d{1,12}$/u;

/** The film id, once the caller has proved to be the owner. */
async function authenticate(
  request: Request,
  params: Readonly<Record<string, string | undefined>>,
): Promise<Target> {
  const session = new OwnerSession(runtime.env().CRON_SECRET);
  if (!(await session.allows(request))) {
    throw new ApiError(
      401,
      '/problems/unauthorized',
      'Unauthorized',
      'Sign in at /auth/login, or send the operator token as a Bearer Authorization header.',
      { headers: { 'WWW-Authenticate': 'Bearer' } },
    );
  }
  const id = params['id'];
  if (!id || !IMDB_ID.test(id)) {
    throw ApiError.notFound('movie');
  }
  return { id };
}

/** The body of a `PUT`. */
const AnswerBody = z.strictObject({ value: z.enum(['want', 'maybe', 'skip']) });

/** The answer a `PUT` asks for. */
function checkAnswer(
  body: Readonly<Record<string, unknown>>,
): Parsed<AnswerName> {
  const parsed = AnswerBody.safeParse(body);
  return parsed.success
    ? { ok: true, value: parsed.data.value }
    : {
        ok: false,
        errors: parsed.error.issues.map(
          (issue) => `${issue.path.join('.') || 'body'}: ${issue.message}`,
        ),
      };
}

/** `PUT` sets or replaces the answer (204); `DELETE` takes it back (204, or 404 when there is none). */
export const movieAnswer = new Api<Target>({
  origin: (request) => appOrigins.of(request),
  auth: { authenticate },
})
  .on('PUT', {
    input: checkAnswer,
    body: {
      notObject: 'The body must be an answer object.',
      invalid: 'The answer is not valid.',
    },
    handle: async ({
      input,
      caller,
    }: {
      readonly input: AnswerName;
      readonly caller: Target;
    }) => {
      const { movies, rankings } = services();
      if (!(await movies.has(caller.id))) {
        throw ApiError.notFound('movie');
      }
      await rankings.answer(caller.id, input);
    },
  })
  .on('DELETE', {
    handle: async ({ caller }: { readonly caller: Target }) => {
      if (!(await services().rankings.retract(caller.id))) {
        throw ApiError.notFound('answer');
      }
    },
  });
