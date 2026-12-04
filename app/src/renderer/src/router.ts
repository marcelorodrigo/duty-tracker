import { createRouter, createWebHashHistory, type RouteRecordRaw } from 'vue-router'
import CalendarFeedDebugPage from '~/pages/CalendarFeedDebugPage.vue'
import EarningsDebugPage from '~/pages/EarningsDebugPage.vue'
import EditOnCallPeriodPage from '~/pages/EditOnCallPeriodPage.vue'
import EarningsPage from '~/pages/EarningsPage.vue'
import HomePage from '~/pages/HomePage.vue'
import IncidentsDebugPage from '~/pages/IncidentsDebugPage.vue'
import MigrationDebugPage from '~/pages/MigrationDebugPage.vue'
import NewOnCallPeriodPage from '~/pages/NewOnCallPeriodPage.vue'
import NotFoundPage from '~/pages/NotFoundPage.vue'
import OnCallPeriodPage from '~/pages/OnCallPeriodPage.vue'
import PastPage from '~/pages/PastPage.vue'
import ProfileDebugPage from '~/pages/ProfileDebugPage.vue'
import RatesDebugPage from '~/pages/RatesDebugPage.vue'
import ReportPage from '~/pages/ReportPage.vue'
import SettingsAllowancePage from '~/pages/SettingsAllowancePage.vue'
import SettingsLayout from '~/pages/SettingsLayout.vue'
import SettingsProfilePage from '~/pages/SettingsProfilePage.vue'

/**
 * The routes the Nuxt tree had, one for one: the home screen, the past list, the settings tabs with
 * their index redirect, the five period screens, and the 404 catch-all. The file-based pages became
 * these records, and the nested ones keep their parent: `/settings` renders the tab layout, and
 * `oncall/[id].vue` is both the period screen and the parent of `edit`, `earnings` and `report`.
 *
 * Hash history, not HTML5 history: the renderer is served from `app://`, where a deep path like
 * `/periods` has no file behind it. With a hash, every route is a request for `index.html`.
 */
export const appRoutes: RouteRecordRaw[] = [
  { path: '/', name: 'home', component: HomePage },
  { path: '/past', name: 'past', component: PastPage },
  {
    path: '/settings',
    name: 'settings',
    component: SettingsLayout,
    children: [
      // `/settings/index.vue` in the Nuxt tree: the index redirect, not a screen of its own.
      { path: '', name: 'settings-index', redirect: { name: 'settings-profile' } },
      { path: 'profile', name: 'settings-profile', component: SettingsProfilePage },
      { path: 'allowance', name: 'settings-allowance', component: SettingsAllowancePage }
    ]
  },
  { path: '/oncall/new', name: 'oncall-new', component: NewOnCallPeriodPage },
  {
    // `oncall/[id].vue` in the Nuxt tree: the detail page is also the parent that renders its child
    // screens, so `edit`, `earnings` and `report` stay inside it rather than beside it.
    path: '/oncall/:id(\\d+)',
    name: 'oncall-detail',
    component: OnCallPeriodPage,
    children: [
      { path: 'edit', name: 'oncall-edit', component: EditOnCallPeriodPage },
      { path: 'earnings', name: 'oncall-earnings', component: EarningsPage },
      { path: 'report', name: 'oncall-report', component: ReportPage }
    ]
  },
  { path: '/:pathMatch(.*)*', name: 'not-found', component: NotFoundPage }
]

/**
 * The temporary routes the milestone-3 slices are demonstrated through. Each screen ticket deletes
 * its own (#501–#503, #505); they are kept out of `appRoutes` so "the app's routes" stays the set
 * the Nuxt app had.
 */
export const debugRoutes: RouteRecordRaw[] = [
  { path: '/debug/profile', name: 'debug-profile', component: ProfileDebugPage },
  { path: '/debug/rates', name: 'debug-rates', component: RatesDebugPage },
  { path: '/debug/incidents', name: 'debug-incidents', component: IncidentsDebugPage },
  { path: '/debug/earnings', name: 'debug-earnings', component: EarningsDebugPage },
  {
    path: '/debug/calendar-feed',
    name: 'debug-calendar-feed',
    component: CalendarFeedDebugPage
  },
  { path: '/debug/migration', name: 'debug-migration', component: MigrationDebugPage }
]

export const routes: RouteRecordRaw[] = [...appRoutes, ...debugRoutes]

export function createAppRouter(): ReturnType<typeof createRouter> {
  return createRouter({
    history: createWebHashHistory(),
    routes
  })
}
