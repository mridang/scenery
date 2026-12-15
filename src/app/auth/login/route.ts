/**
 * `/auth/login`: the owner's sign-in form. A browser flow with a form post and
 * a cookie, so it lives outside `/api`. The logic lives in `./_controller`.
 */

export { signInForm as GET, signIn as POST } from './_controller';

export const dynamic = 'force-dynamic';
