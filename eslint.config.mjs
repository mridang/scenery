import { fileURLToPath } from 'node:url';
import { includeIgnoreFile } from '@eslint/compat';
import mridangPlugin from '@mridang/eslint-defaults';
import drizzle from 'eslint-plugin-drizzle';

/** The domain's modules: each is a folder under `src/domain/modules`. */
const MODULES = [
  'genres',
  'movies',
  'omdb',
  'operations',
  'people',
  'push',
  'rankings',
  'sources',
  'tmdb',
  'torrents',
];

/** A group that bans an import by every path a file could reach it with. */
const reach = (name, depth = 4) => [
  `@/domain/${name}`,
  `@/domain/${name}/**`,
  ...Array.from({ length: depth }, (_, index) => {
    const up = '../'.repeat(index + 1);
    return [`${up}${name}`, `${up}${name}/**`];
  }).flat(),
];

const noApp = {
  group: ['@/app', '@/app/**', '@/workflows', '@/workflows/**'],
  message:
    'The domain never imports an entry point: routes, pages and Cloudflare Workflows call the domain, not the other way round.',
};

/** What a module may not import: another module, a workflow, a view, the root, the database. */
const moduleBoundary = (own) => [
  {
    group: MODULES.filter((name) => name !== own).flatMap((name) => [
      `@/domain/modules/${name}`,
      `@/domain/modules/${name}/**`,
      ...Array.from({ length: 4 }, (_, index) => {
        const up = '../'.repeat(index + 1);
        return [`${up}${name}`, `${up}${name}/**`];
      }).flat(),
    ]),
    message:
      'A module never imports another module. Declare a port in ports.ts and let services.ts satisfy it.',
  },
  {
    group: [
      ...reach('workflows'),
      ...reach('views'),
      '@/domain/services',
      '@/domain/db',
      '@/domain/db/**',
      ...reach('adapters'),
    ],
    message:
      'A module never imports an adapter, a workflow, a view, the composition root or the combined schema.',
  },
  noApp,
];

export default [
  includeIgnoreFile(fileURLToPath(new URL('.gitignore', import.meta.url))),
  {
    ignores: [
      'worker-configuration.d.ts',
      'migrations/**',
      // JSONC config — comments/trailing commas trip the strict JSON
      // language the eslint-defaults preset registers for it.
      'wrangler.jsonc',
      // src/worker.ts is the wrangler entry. It imports from
      // `.open-next/worker.js` (generated post-build) and is excluded
      // from tsconfig — type-aware lint can't parse it.
      'src/worker.ts',
    ],
  },
  ...mridangPlugin.configs.recommended,
  {
    languageOptions: {
      parserOptions: {
        project: './tsconfig.json',
        tsconfigRootDir: import.meta.dirname,
      },
    },
    settings: {
      // `cloudflare:workers` is a Workers runtime built-in (like Node's
      // `node:` modules) — an ambient module with no file to resolve to.
      // Whitelist it globally so `import/no-unresolved` stays active for
      // everything else.
      'import/core-modules': ['cloudflare:workers'],
    },
  },
  {
    // Tailwind v4 drives styling through at-rules (@theme, @apply,
    // @custom-variant, …) that the css plugin's at-rule validator doesn't
    // know about. Tailwind owns this syntax, so disable just that check
    // for CSS while keeping the rest of the css ruleset active.
    // Next.js font loaders inject custom properties (e.g. --font-geist-sans,
    // --font-geist-mono) at runtime that the property validator can't see,
    // so disable no-invalid-properties for the same reason.
    files: ['**/*.css'],
    rules: {
      'css/no-invalid-at-rules': 'off',
      'css/no-invalid-properties': 'off',
    },
  },
  {
    // eslint-plugin-sonarjs 4.2.3 restricts no-empty-test-file to test-case
    // files, but the preset enables it for every file. Keep it on for test
    // files only, so helpers and sources are not reported.
    ignores: ['**/*.test.*', '**/*.spec.*', '**/*.cy.*'],
    rules: {
      'sonarjs/no-empty-test-file': 'off',
    },
  },
  {
    // Drizzle safety net: a bare .delete()/.update() on the db wipes or
    // rewrites the whole table. Require a .where() on every one. Our
    // drizzle instance is reached as `this.db` in the repositories.
    files: ['src/**/*.ts'],
    plugins: { drizzle },
    rules: {
      'drizzle/enforce-delete-with-where': [
        'error',
        { drizzleObjectName: ['db'] },
      ],
      'drizzle/enforce-update-with-where': [
        'error',
        { drizzleObjectName: ['db'] },
      ],
    },
  },
  {
    // TypeScript checks unresolved identifiers better than eslint's
    // core no-undef, and the latter doesn't see Cloudflare Workers
    // ambient globals (D1Database, Fetcher, CloudflareEnv).
    files: ['**/*.ts', '**/*.tsx', '**/*.mts'],
    rules: {
      'no-undef': 'off',
      // The next/* plugin shipped via mridang's config doesn't load
      // here. Disable the unresolved rule definition rather than wire
      // the plugin since the underlying check is already covered by
      // next-config-typescript's compiler-level rules.
      '@next/next/no-img-element': 'off',
    },
  },
  ...MODULES.map((name) => ({
    // Rule 1 and 3 of the domain layout: a module stands alone.
    files: [`src/domain/modules/${name}/**/*.{ts,tsx}`],
    rules: {
      'no-restricted-imports': ['error', { patterns: moduleBoundary(name) }],
    },
  })),
  {
    // Rule 5: a workflow holds no repository, no table and no database client.
    // The documented read models (`read-*.ts`) are the exception: their SQL
    // joins several modules' tables and reads the combined schema.
    files: ['src/domain/workflows/**/*.ts'],
    ignores: ['src/domain/workflows/read-*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '**/repository',
                '@/domain/modules/*/repository',
                '**/schema',
                '@/domain/modules/*/schema',
                '@/domain/db',
                '@/domain/db/**',
                '@/domain/services',
                ...reach('views'),
              ],
              message:
                'A workflow takes module services as arguments. It imports no repository, table, database client or view.',
            },
            noApp,
          ],
        },
      ],
    },
  },
  {
    files: ['src/domain/workflows/read-*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@/domain/services', ...reach('views')],
              message:
                'A read model does not import the composition root or a view.',
            },
            noApp,
          ],
        },
      ],
    },
  },
  {
    // Everything else in the domain (the platform kit, the views, the
    // composition root) still never imports an entry point. The one shim is
    // `worker-extras.ts`: the Worker entry re-exports the Cloudflare Workflow
    // classes through it, so it is the entry point's own hook and is exempt.
    ignores: ['src/domain/worker-extras.ts'],
    files: [
      'src/domain/*.ts',
      'src/domain/{adapters,db,http,images,transport,views}/**/*.{ts,tsx}',
    ],
    rules: {
      'no-restricted-imports': ['error', { patterns: [noApp] }],
    },
  },
  {
    // Behaviour lives in classes with constructor injection. A module or a
    // workflow exports classes, types and constants, never a free function.
    files: ['src/domain/modules/**/*.{ts,tsx}', 'src/domain/workflows/**/*.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'ExportNamedDeclaration > FunctionDeclaration',
          message: 'Export a class, not a function.',
        },
        {
          selector: 'ExportDefaultDeclaration > FunctionDeclaration',
          message: 'Export a class, not a function.',
        },
        {
          selector:
            'ExportNamedDeclaration > VariableDeclaration > VariableDeclarator[init.type=/^(ArrowFunctionExpression|FunctionExpression)$/]',
          message: 'Export a class, not a function expression.',
        },
        {
          selector:
            'ExportDefaultDeclaration > :matches(ArrowFunctionExpression, FunctionExpression)',
          message: 'Export a class, not a function expression.',
        },
      ],
    },
  },
];
