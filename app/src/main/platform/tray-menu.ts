import type { MenuItemConstructorOptions } from 'electron'
import type { CurrentOnCall } from '../usecase/on-call-period/current'

/**
 * What the tray's menu says and offers (#506), built as data so a suite can read it without a
 * status bar. `tray.ts` turns the template into an Electron `Menu`; the wording and the
 * enablement rules live here.
 */
export interface TrayMenuActions {
  /** Bring the window forward, on whatever screen it was left on. */
  openApp(): void
  /** Open the period screen with its log-incident dialog waiting. */
  logIncident(periodId: number): void
  report(periodId: number): void
  checkForUpdates(): void
  quit(): void
}

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec'
] as const

/** `'02 Jun 14:00'` from the store's `'YYYY-MM-DDTHH:MM'`; no `Date`, so no zone can shift it. */
export function formatMoment(timestamp: string): string {
  const [, month, day] = timestamp.slice(0, 10).split('-')

  return `${day} ${MONTHS[Number(month) - 1]} ${timestamp.slice(11, 16)}`
}

/**
 * The one line the tray shows: what the on-call arrangement is right now. A scheduled period is not
 * "on call" yet, so it says when the duty starts rather than claiming it.
 */
export function statusLabel(current: CurrentOnCall): string {
  const period = current.period

  if (period === null) {
    return 'No on-call period'
  }

  return current.status === 'active'
    ? `On call until ${formatMoment(period.endDateTime)}`
    : `On call from ${formatMoment(period.startDateTime)}`
}

/** What a hover over the icon says; the menu's first row is the same line. */
export function statusToolTip(current: CurrentOnCall): string {
  return `Duty Tracker — ${statusLabel(current)}`
}

/**
 * The context menu's rows. "Log incident" is offered only while a period is in progress: the
 * domain refuses an incident whose window lies in the future, so on a scheduled period the row
 * would only produce a refusal (#501). "Open report" is offered for the scheduled period too —
 * it is a legitimate, if empty, report.
 */
export function trayMenuTemplate(
  current: CurrentOnCall,
  actions: TrayMenuActions
): MenuItemConstructorOptions[] {
  const periodId = current.period?.id
  const onCall = periodId !== undefined && current.status === 'active'

  return [
    { label: statusLabel(current), enabled: false },
    { type: 'separator' },
    { label: 'Open Duty Tracker', click: () => actions.openApp() },
    {
      label: 'Log incident',
      enabled: onCall,
      click: () => {
        if (onCall) {
          actions.logIncident(periodId)
        }
      }
    },
    {
      label: 'Open report',
      enabled: periodId !== undefined,
      click: () => {
        if (periodId !== undefined) {
          actions.report(periodId)
        }
      }
    },
    { label: 'Check for Updates…', click: () => actions.checkForUpdates() },
    { type: 'separator' },
    { label: 'Quit Duty Tracker', click: () => actions.quit() }
  ]
}
