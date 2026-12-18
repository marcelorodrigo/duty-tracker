import { fileURLToPath } from 'node:url'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vitest/config'

const sourceRoot = fileURLToPath(new URL('./src', import.meta.url))

export default defineConfig({
  test: {
    // `json` feeds scripts/sonar-test-execution.mjs, which converts it to the generic test
    // execution report SonarQube reads via `sonar.testExecutionReportPaths`. SonarJS has no JUnit
    // support, so a JUnit reporter would be silently ignored.
    reporters: ['default', 'json'],
    outputFile: { json: './coverage/test-results.json' },
    projects: [
      {
        resolve: {
          alias: {
            '~': sourceRoot
          }
        },
        test: {
          name: 'main',
          include: ['test/main/**/*.{test,spec}.ts'],
          environment: 'node'
        }
      },
      {
        plugins: [vue(), tailwindcss()],
        resolve: {
          alias: {
            '~': sourceRoot
          }
        },
        test: {
          name: 'renderer',
          include: ['test/renderer/**/*.{test,spec}.ts'],
          environment: 'happy-dom',
          // The Popover API shim; see test/renderer/support/environment.ts.
          setupFiles: ['./test/renderer/support/environment.ts']
        }
      }
    ],
    coverage: {
      provider: 'v8',
      reporter: ['lcov', 'text'],
      include: ['src/**/*.{ts,vue}'],
      // The entry point is wiring; declaration files carry no runnable code, so scoring them as
      // uncovered only dilutes the number.
      exclude: ['src/main.ts', '**/*.d.ts'],
      reportsDirectory: './coverage'
    }
  }
})
