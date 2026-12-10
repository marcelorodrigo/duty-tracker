import { resolve } from 'node:path'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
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
      // Tailwind's own Vite plugin compiles `@import "tailwindcss"` in `main.css`; the renderer
      // carries no component resolver and no auto-imports, so nothing else has to scan the tree.
      tailwindcss()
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
