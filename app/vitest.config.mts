import { fileURLToPath } from 'node:url'
import vue from '@vitejs/plugin-vue'
import ui from '@nuxt/ui/vite'
import { defineConfig } from 'vitest/config'

const appRoot = fileURLToPath(new URL('.', import.meta.url))
const rendererSrc = fileURLToPath(new URL('./src/renderer/src', import.meta.url))

// The same Nuxt UI wiring the build uses (`electron.vite.config.mts`): the theme colours must match,
// or a test would pass against a stylesheet the app never produces, and the icons are bundled for
// the same reason the build bundles them — an icon resolved from the network is a test that needs
// one.
const nuxtUi = ui({
  root: appRoot,
  autoImport: false,
  // Mirrors the build: the app's own components are imported explicitly, Nuxt UI's are resolved.
  components: { dirs: [] },
  theme: { colors: ['primary', 'secondary', 'success', 'info', 'warning', 'error'] },
  ui: { colors: { primary: 'amber', neutral: 'stone' } },
  // Scanning keeps every `i-lucide-*` the components mention local.
  icon: { clientBundle: { scan: { globInclude: ['src/renderer/**/*.{vue,ts}'] } } }
})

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
        plugins: [vue(), nuxtUi],
        resolve: {
          alias: {
            '~': rendererSrc
          }
        },
        test: {
          name: 'renderer',
          include: ['test/renderer/**/*.{test,spec}.ts'],
          environment: 'happy-dom',
          // happy-dom has no Popover API; the one shim `@ui-sdk/vue` needs is a test artefact.
          setupFiles: ['./test/renderer/support/environment.ts']
        }
      }
    ],
    coverage: {
      provider: 'v8',
      reporter: ['lcov', 'text'],
      include: ['src/**/*.{ts,vue}'],
      // The entry point is wiring; declaration files (and the generated components.d.ts) carry no
      // runnable code, so scoring them as uncovered only dilutes the number.
      exclude: ['src/renderer/src/main.ts', '**/*.d.ts', 'src/renderer/components.d.ts'],
      reportsDirectory: './coverage'
    }
  }
})
