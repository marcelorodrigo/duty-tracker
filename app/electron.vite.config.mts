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
      alias: {
        '@': resolve(__dirname, 'src/renderer/src')
      }
    },
    plugins: [
      vue(),
      // `root` must be the app root, not the renderer root electron-vite uses: Nuxt UI writes its
      // generated theme templates to `<root>/node_modules/.nuxt-ui`, and Tailwind only scans them
      // from there. Points at the sub-root and the theme classes disappear from the stylesheet.
      ui({ root: __dirname })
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
