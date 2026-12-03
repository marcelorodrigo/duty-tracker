import { createRouter, createWebHashHistory } from 'vue-router'
import CalendarFeedDebugPage from './pages/CalendarFeedDebugPage.vue'
import EarningsDebugPage from './pages/EarningsDebugPage.vue'
import HomePage from './pages/HomePage.vue'
import IncidentsDebugPage from './pages/IncidentsDebugPage.vue'
import MigrationDebugPage from './pages/MigrationDebugPage.vue'
import ProfileDebugPage from './pages/ProfileDebugPage.vue'
import RatesDebugPage from './pages/RatesDebugPage.vue'

/**
 * Hash history, not HTML5 history: the renderer is served from `app://`, where a deep path like
 * `/periods` has no file behind it. With a hash, every route is a request for `index.html`.
 *
 * `/debug/profile`, `/debug/rates`, `/debug/incidents`, `/debug/earnings`, `/debug/calendar-feed`
 * and `/debug/migration` are the temporary routes the profile (#489), rate (#490), incident (#493),
 * earnings (#494), calendar-feed (#497) and import/export (#498) slices are demonstrated through;
 * the screens replace them in #500–#503 and #505, and the wizard in #504.
 */
export function createAppRouter(): ReturnType<typeof createRouter> {
  return createRouter({
    history: createWebHashHistory(),
    routes: [
      { path: '/', name: 'home', component: HomePage },
      { path: '/debug/profile', name: 'debug-profile', component: ProfileDebugPage },
      { path: '/debug/rates', name: 'debug-rates', component: RatesDebugPage },
      { path: '/debug/incidents', name: 'debug-incidents', component: IncidentsDebugPage },
      { path: '/debug/earnings', name: 'debug-earnings', component: EarningsDebugPage },
      {
        path: '/debug/calendar-feed',
        name: 'debug-calendar-feed',
        component: CalendarFeedDebugPage
      },
      {
        path: '/debug/migration',
        name: 'debug-migration',
        component: MigrationDebugPage
      }
    ]
  })
}
