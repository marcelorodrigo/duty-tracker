import { createRouter, createWebHashHistory } from 'vue-router'
import EarningsDebugPage from './pages/EarningsDebugPage.vue'
import HomePage from './pages/HomePage.vue'
import IncidentsDebugPage from './pages/IncidentsDebugPage.vue'
import ProfileDebugPage from './pages/ProfileDebugPage.vue'
import RatesDebugPage from './pages/RatesDebugPage.vue'

/**
 * Hash history, not HTML5 history: the renderer is served from `app://`, where a deep path like
 * `/periods` has no file behind it. With a hash, every route is a request for `index.html`.
 *
 * `/debug/profile`, `/debug/rates`, `/debug/incidents` and `/debug/earnings` are the temporary
 * routes the profile (#489), rate (#490), incident (#493) and earnings (#494) slices are demonstrated
 * through; the screens replace them in #500–#503.
 */
export function createAppRouter(): ReturnType<typeof createRouter> {
  return createRouter({
    history: createWebHashHistory(),
    routes: [
      { path: '/', name: 'home', component: HomePage },
      { path: '/debug/profile', name: 'debug-profile', component: ProfileDebugPage },
      { path: '/debug/rates', name: 'debug-rates', component: RatesDebugPage },
      { path: '/debug/incidents', name: 'debug-incidents', component: IncidentsDebugPage },
      { path: '/debug/earnings', name: 'debug-earnings', component: EarningsDebugPage }
    ]
  })
}
