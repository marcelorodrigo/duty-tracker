import { createRouter, createWebHashHistory, type RouteRecordRaw } from 'vue-router'
import CalendarFeedPage from '~/pages/CalendarFeedPage.vue'
import EditOnCallPeriodPage from '~/pages/EditOnCallPeriodPage.vue'
import EarningsPage from '~/pages/EarningsPage.vue'
import HomePage from '~/pages/HomePage.vue'
import NewOnCallPeriodPage from '~/pages/NewOnCallPeriodPage.vue'
import NotFoundPage from '~/pages/NotFoundPage.vue'
import OnCallPeriodPage from '~/pages/OnCallPeriodPage.vue'
import PastPage from '~/pages/PastPage.vue'
import ReportPage from '~/pages/ReportPage.vue'
import SettingsAllowancePage from '~/pages/SettingsAllowancePage.vue'
import SettingsDataPage from '~/pages/SettingsDataPage.vue'
import SettingsLayout from '~/pages/SettingsLayout.vue'
import SettingsProfilePage from '~/pages/SettingsProfilePage.vue'

/**
 * The routes the Nuxt tree had, one for one, plus the two screens this port adds: the legacy
 * import's settings tab (#504) and the calendar-feed preview (#505). The file-based pages became
 * these records, and the nested ones keep their parent: `/settings` renders the tab layout, and
 * `oncall/[id].vue` is both the period screen and the parent of `edit`, `earnings` and `report`.
 *
 * Hash history, not HTML5 history: the renderer is served from `app://`, where a deep path like
 * `/periods` has no file behind it. With a hash, every route is a request for `index.html`.
 */
export const appRoutes: RouteRecordRaw[] = [
  { path: '/', name: 'home', component: HomePage },
  { path: '/past', name: 'past', component: PastPage },
  { path: '/calendar-feed', name: 'calendar-feed', component: CalendarFeedPage },
  {
    path: '/settings',
    name: 'settings',
    component: SettingsLayout,
    children: [
      // `/settings/index.vue` in the Nuxt tree: the index redirect, not a screen of its own.
      { path: '', name: 'settings-index', redirect: { name: 'settings-profile' } },
      { path: 'profile', name: 'settings-profile', component: SettingsProfilePage },
      { path: 'allowance', name: 'settings-allowance', component: SettingsAllowancePage },
      { path: 'data', name: 'settings-data', component: SettingsDataPage }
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
 * The routes the window mounts. The milestone-3 debug routes are gone: the calendar feed's preview
 * was the last one, and #505 replaced it with the screen in `appRoutes`.
 */
export const routes: RouteRecordRaw[] = appRoutes

export function createAppRouter(): ReturnType<typeof createRouter> {
  return createRouter({
    history: createWebHashHistory(),
    routes
  })
}
