// @ts-check
import js from '@eslint/js'
import { defineConfig, globalIgnores } from 'eslint/config'
import pluginVue from 'eslint-plugin-vue'
import globals from 'globals'
import tseslint from 'typescript-eslint'

// Bare builtin specifiers: `node:` is covered by a prefix pattern, these are the rest of Node's list.
const NODE_BUILTINS = [
  'assert',
  'async_hooks',
  'buffer',
  'child_process',
  'cluster',
  'console',
  'constants',
  'crypto',
  'dgram',
  'diagnostics_channel',
  'dns',
  'domain',
  'events',
  'fs',
  'http',
  'http2',
  'https',
  'inspector',
  'module',
  'net',
  'os',
  'path',
  'perf_hooks',
  'process',
  'punycode',
  'querystring',
  'readline',
  'repl',
  'sqlite',
  'stream',
  'string_decoder',
  'sys',
  'timers',
  'tls',
  'trace_events',
  'tty',
  'url',
  'util',
  'v8',
  'vm',
  'wasi',
  'worker_threads',
  'zlib'
]

// One pattern for the specifiers a component may not import at all, static or dynamic. `\/` is an
// escaped slash: this string becomes the body of an esquery regex (`[value=/.../]`).
const RESTRICTED_MODULE_PATTERN = `^(node:|electron($|\\/)|(${[...NODE_BUILTINS].join('|')})($|\\/))`

// Reading the clock is `src/main/domain/clock.ts`'s job (#488): a `new Date()` in a use case is a
// time a test cannot freeze, and a wall-clock value the machine's zone can shift. Tests are exempt
// because a fixed instant is exactly what they need to build.
const CLOCK_SYNTAX = [
  {
    selector: "NewExpression[callee.name='Date']",
    message:
      'Read the time through the injected Clock (src/main/domain/clock.ts), never `new Date()` (#488).'
  },
  {
    selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']",
    message:
      'Read the time through the injected Clock (src/main/domain/clock.ts), never `Date.now()` (#488).'
  }
]

export default defineConfig([
  // `test/fixtures` is deliberately wrong code: dependency-cruiser is what judges it.
  globalIgnores(['out/**', 'coverage/**', 'components.d.ts', 'test/fixtures/**']),
  js.configs.recommended,
  tseslint.configs.recommended,
  pluginVue.configs['flat/recommended'],
  {
    files: ['**/*.vue'],
    languageOptions: {
      parserOptions: {
        parser: tseslint.parser,
        extraFileExtensions: ['.vue'],
        sourceType: 'module'
      }
    }
  },
  {
    files: [
      'src/main/**/*.ts',
      'src/preload/**/*.ts',
      'scripts/**/*.mjs',
      '*.config.mts?',
      'playwright.config.ts',
      'e2e/**/*.ts',
      '.dependency-cruiser.cjs',
      'test/main/**/*.ts'
    ],
    languageOptions: {
      globals: globals.node
    }
  },
  {
    // The rendering side of the rule, which the renderer block below re-lists next to its own
    // expression; `ignores` keeps the port itself, the one legitimate reader.
    files: ['src/**/*.ts', 'src/**/*.vue'],
    ignores: ['src/main/domain/clock.ts'],
    rules: {
      'no-restricted-syntax': ['error', ...CLOCK_SYNTAX]
    }
  },
  {
    files: ['src/renderer/**/*.{ts,vue}', 'test/renderer/**/*.{ts,vue}'],
    languageOptions: {
      globals: globals.browser
    },
    rules: {
      // The renderer is sandboxed and its program declares no Node typings (tsconfig.web.json).
      // This rule is the enforcement, because Nuxt UI's type graph - `Locale` re-exports every
      // component, whose prop types import `@nuxt/schema` - drags `@types/node` into that program
      // whatever the config says.
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['node:*', ...NODE_BUILTINS, ...NODE_BUILTINS.map((name) => `${name}/*`)],
              message:
                'The renderer has no Node.js: filesystem, process and network work belongs to the main process behind an IPC operation (#487).'
            },
            {
              group: ['electron', 'electron/*'],
              message:
                'The sandboxed renderer reaches the main process through a named IPC operation (#487), never Electron directly.'
            }
          ]
        }
      ],
      // `no-restricted-imports` only inspects static imports; `await import('node:fs')` is the same
      // reach into Node, so it is banned by the expression that evaluates to a module name.
      'no-restricted-syntax': [
        'error',
        ...CLOCK_SYNTAX,
        {
          selector: `ImportExpression > Literal[value=/${RESTRICTED_MODULE_PATTERN}/]`,
          message:
            'Dynamic imports of Node and Electron are as blocked as static ones: the renderer reaches the main process through a named IPC operation (#487).'
        },
        {
          // The vocabulary names each glyph, so the bundle carries those glyphs and no others. A
          // namespace or default import is the set: every glyph ships and none of them is a concept.
          selector:
            "ImportDeclaration[source.value='@lucide/vue'] > ImportDefaultSpecifier, ImportDeclaration[source.value='@lucide/vue'] > ImportNamespaceSpecifier",
          message:
            'Import each glyph by name from @lucide/vue in src/renderer/src/icons.ts; a set-wide import bundles every icon (#600).'
        }
      ]
    }
  }
])
