import { createRouter, createWebHashHistory } from 'vue-router'
import HomePage from './pages/HomePage.vue'

/**
 * Hash history, not HTML5 history: the renderer is served from `app://`, where a deep path like
 * `/periods` has no file behind it. With a hash, every route is a request for `index.html`.
 */
export function createAppRouter(): ReturnType<typeof createRouter> {
  return createRouter({
    history: createWebHashHistory(),
    routes: [{ path: '/', name: 'home', component: HomePage }]
  })
}
