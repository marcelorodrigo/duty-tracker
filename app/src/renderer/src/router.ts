import { createRouter, createWebHashHistory } from 'vue-router'
import HomePage from './pages/HomePage.vue'
import ProfileDebugPage from './pages/ProfileDebugPage.vue'

/**
 * Hash history, not HTML5 history: the renderer is served from `app://`, where a deep path like
 * `/periods` has no file behind it. With a hash, every route is a request for `index.html`.
 *
 * `/debug/profile` is the temporary route the profile slice (#489) is demonstrated through; the
 * settings screens replace it in #503.
 */
export function createAppRouter(): ReturnType<typeof createRouter> {
  return createRouter({
    history: createWebHashHistory(),
    routes: [
      { path: '/', name: 'home', component: HomePage },
      { path: '/debug/profile', name: 'debug-profile', component: ProfileDebugPage }
    ]
  })
}
