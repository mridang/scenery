import { access } from 'node:fs/promises';

/** The globs, only for a folder this app has, so knip finds nothing to hint about. */
const whenPresent = async (folder: string, glob: string) => {
  try {
    await access(folder);
    return [glob];
  } catch {
    return [];
  }
};

export default {
  entry: [
    'open-next.config.ts',
    // Bundled to standalone pages by build:views, never imported.
    ...(await whenPresent('src/views', 'src/views/*.tsx')),
  ],
  ignore: [
    'public/**',
    // Shared library code this app carries but does not import yet.
    'src/lib/oauth/**',
    'src/lib/webhooks/**',
    ...(await whenPresent('skills', 'skills/**')),
  ],
  // Knip reads the `cloudflare:workers` import of the Workflows as a package
  // called `cloudflare`. The @emnapi packages are listed only so the lockfile
  // carries the WebAssembly runtime that `npm ci` needs on Linux. The auth
  // packages and undici belong to the shared library code, parts of which this
  // app does not import yet.
  ignoreDependencies: [
    'cloudflare',
    /^@emnapi\//u,
    /^@better-auth\//u,
    'better-auth',
    'better-call',
    'undici',
  ],
  tags: ['+public'],
};
