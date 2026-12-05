import { onScopeDispose } from 'vue'
import type { Router } from 'vue-router'
import { appCommandSchema } from '../../../contract/commands'

/**
 * The window's side of #506: the tray and the application menu send a command, and this turns it
 * into a route. The renderer owns the paths, so main names a screen ("log an incident for period
 * 7") and this decides where that lives.
 *
 * The payload is parsed rather than trusted: `app:command` is declared in the contract like an
 * operation, and a malformed command is ignored instead of navigating somewhere unintended.
 */
export function useAppCommands(router: Router): void {
  const stop = window.api.commands.on((command) => {
    const parsed = appCommandSchema.safeParse(command)

    if (!parsed.success) {
      return
    }

    switch (parsed.data.type) {
      case 'log-incident':
        void router.push({
          name: 'oncall-detail',
          params: { id: parsed.data.periodId },
          // The detail screen opens its incident dialog and clears this, so a reload does not
          // reopen it.
          query: { incident: 'new' }
        })

        return
      case 'open-report':
        void router.push({
          name: 'oncall-report',
          params: { id: parsed.data.periodId }
        })
    }
  })

  onScopeDispose(stop)
}
