import { resolve } from 'node:path'
import vue from '@vitejs/plugin-vue'
import ui from '@nuxt/ui/vite'
import { defineConfig } from 'electron-vite'

export default defineConfig({
  main: {},
  preload: {},
  renderer: {
    root: resolve(__dirname, 'src/renderer'),
    resolve: {
      // One alias for the renderer's source, spelled the way the Nuxt tree spelled it:
      // `~/queries/...`, `~/composables/...`, `~/components/...`. There is deliberately no second
      // name for the same root; two aliases are how imports drift apart.
      alias: {
        '~': resolve(__dirname, 'src/renderer/src')
      }
    },
    plugins: [
      vue(),
      // `root` must be the app root, not the renderer root electron-vite uses: Nuxt UI writes its
      // generated theme templates to `<root>/node_modules/.nuxt-ui`, and Tailwind only scans them
      // from there. Points at the sub-root and the theme classes disappear from the stylesheet.
      //
      // `autoImport: false` because the renderer has left Nuxt: Vue's APIs, the router, the app's
      // composables and its own components are all imported where they are used. Nuxt UI's
      // components are still resolved by its Vite plugin (that is the integration's job, and
      // `components.d.ts` is generated from it), and the icon collections are bundled so a window
      // never fetches one at runtime.
      ui({
        root: __dirname,
        autoImport: false,
        // Nuxt registered `app/components` globally; the renderer imports its own components where
        // it uses them. Nuxt UI's components still resolve through the plugin's own resolver.
        components: { dirs: [] },
        theme: { colors: ['primary', 'secondary', 'success', 'info', 'warning', 'error'] },
        ui: { colors: { primary: 'amber', neutral: 'stone' } },
        icon: {
          clientBundle: {
            scan: { globInclude: ['src/renderer/**/*.{vue,ts}'] }
          }
        }
      })
    ],
    server: {
      // Fixed port: the renderer is loaded over `app://`, so the HMR client cannot infer the dev
      // server from `location` and both sides have to agree on one address.
      port: 5173,
      strictPort: true,
      hmr: { protocol: 'ws', host: 'localhost', port: 5173 }
    }
  }
})
