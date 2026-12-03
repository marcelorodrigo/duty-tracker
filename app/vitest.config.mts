import { fileURLToPath } from 'node:url'
import vue from '@vitejs/plugin-vue'
import ui from '@nuxt/ui/vite'
import { defineConfig } from 'vitest/config'

const appRoot = fileURLToPath(new URL('.', import.meta.url))
const rendererSrc = fileURLToPath(new URL('./src/renderer/src', import.meta.url))

export default defineConfig({
  test: {
    // `json` feeds scripts/sonar-test-execution.mjs, which converts it to the generic test
    // execution report SonarQube reads via `sonar.testExecutionReportPaths`. SonarJS has no JUnit
    // support, so a JUnit reporter would be silently ignored.
    reporters: ['default', 'json'],
    outputFile: { json: './coverage/test-results.json' },
    projects: [
      {
        test: {
          name: 'main',
          include: ['test/main/**/*.{test,spec}.ts'],
          environment: 'node'
        }
      },
      {
        plugins: [vue(), ui({ root: appRoot })],
        resolve: {
          alias: {
            '@': rendererSrc
          }
        },
        test: {
          name: 'renderer',
          include: ['test/renderer/**/*.{test,spec}.ts'],
          environment: 'happy-dom'
        }
      }
    ],
    coverage: {
      provider: 'v8',
      reporter: ['lcov', 'text'],
      include: ['src/**/*.{ts,vue}'],
      exclude: ['src/renderer/src/main.ts'],
      reportsDirectory: './coverage'
    }
  }
})
