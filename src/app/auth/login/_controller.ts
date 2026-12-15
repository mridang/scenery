/**
 * @packageDocumentation
 *
 * Shows the sign-in form and, for the right token, sets the owner's cookie.
 */

import { runtime } from '@/lib/cloudflare';
import { logError } from '@/utils/log';
import { OwnerSession } from '../_owner';

/** The form, with a line saying why it is shown again. */
function form(status: number, message = ''): Response {
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>Sign in</title></head><body><main><h1>Sign in</h1><p>${message}</p><form method="post" action="/auth/login"><label>Owner token <input type="password" name="token" required autocomplete="current-password"></label> <button type="submit">Sign in</button></form></main></body></html>`,
    { status, headers: { 'content-type': 'text/html; charset=utf-8' } },
  );
}

/** The sign-in form. */
export function signInForm(): Response {
  return form(200);
}

/** Sign in: a redirect home with the cookie, or the form again. */
export async function signIn(request: Request): Promise<Response> {
  const session = new OwnerSession(runtime.env().CRON_SECRET);
  const data = await request.formData().catch(() => new FormData());
  const token = data.get('token');
  if (typeof token !== 'string' || !(await session.isSecret(token))) {
    logError({ event: 'owner.sign_in.refused' });
    return form(401, 'That token is not right.');
  }
  return new Response(null, {
    status: 303,
    headers: { location: '/', 'set-cookie': await session.cookie() },
  });
}
