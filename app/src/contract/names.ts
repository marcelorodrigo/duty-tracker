import type { OperationName } from './operations'

/**
 * The channel list as data. The preload builds its bridge from this array and must not import the
 * schemas (and with them zod), so the list is written out here and `operations.test.ts` fails the
 * moment it and `operations` disagree.
 */
export const operationNames = [
  'profile:create',
  'profile:get',
  'profile:update',
  'profile:delete',
  'clock:now',
  'setup:status',
  'setup:complete',
  'setup:reset',
  'theme:get',
  'theme:set',
  'onCallPeriods:list',
  'onCallPeriods:get',
  'onCallPeriods:create',
  'onCallPeriods:update',
  'onCallPeriods:delete',
  'onCallPeriods:getHolidays',
  'onCallPeriods:replaceHolidays',
  'onCallPeriods:calculate',
  'onCallPeriods:getEarnings',
  'onCallPeriods:getReport',
  'incidents:log',
  'incidents:list',
  'incidents:get',
  'incidents:calculate',
  'incidents:update',
  'incidents:delete',
  'compensationRates:list',
  'compensationRates:create',
  'compensationRates:update',
  'compensationRates:delete',
  'calendarFeed:preview',
  // Settings → Data (#612): the version line, the check it asks for, and the swap the staged build
  // offers. The menu, the tray and the launch timer keep checking in main.
  'update:status',
  'update:check',
  // The self-updater's one write (#507): the window asks main to swap the staged bundle and
  // relaunch.
  'update:restart',
  'sidebar:set'
] as const satisfies readonly OperationName[]

/**
 * The one channel that travels the other way (#506): main sends the window a command. It lives here,
 * beside the operation names, because the preload must not load zod — the command schema does, and
 * a preload that imported `contract/commands.ts` would ship a validator into the sandbox.
 */
export const APP_COMMAND_CHANNEL = 'app:command'
