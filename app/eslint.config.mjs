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
      '*.config.mts?',
      '.dependency-cruiser.cjs',
      'test/main/**/*.ts'
    ],
    languageOptions: {
      globals: globals.node
    }
  },
  {
    files: ['src/renderer/**/*.{ts,vue}', 'test/renderer/**/*.{ts,vue}'],
    languageOptions: {
      globals: globals.browser
    },
    rules: {
      // The renderer is sandboxed and its program inherits no Node typings (tsconfig.web.json), but
      // Nuxt UI's type graph drags `@types/node` in anyway. This rule is what actually stops a
      // component from reaching for the filesystem.
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'electron',
              message:
                'The sandboxed renderer reaches the main process through a named IPC operation (#487), never Electron directly.'
            }
          ],
          patterns: [
            {
              group: ['node:*', ...NODE_BUILTINS],
              message:
                'The renderer has no Node.js: filesystem, process and network work belongs to the main process behind an IPC operation (#487).'
            }
          ]
        }
      ]
    }
  }
])
