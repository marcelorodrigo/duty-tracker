import { fileURLToPath } from 'node:url'
import vue from '@vitejs/plugin-vue'
import ui from '@nuxt/ui/vite'
import { defineConfig } from 'vitest/config'

const appRoot = fileURLToPath(new URL('.', import.meta.url))
const rendererSrc = fileURLToPath(new URL('./src/renderer/src', import.meta.url))

export default defineConfig({
  test: {
    // The JUnit XML is what SonarCloud reads to attribute coverage to individual tests
    // (`sonar.javascript.junit.reportsPaths`); one file collects both projects' results.
    reporters: ['default', 'junit'],
    outputFile: { junit: './coverage/junit.xml' },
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
