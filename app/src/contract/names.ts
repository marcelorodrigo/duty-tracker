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
  // The appearance preference (#597): stored as TEXT and applied to nativeTheme in the same turn.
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
  // The self-updater's one operation (#507): the window asks main to swap the staged bundle and
  // relaunch. Checking stays in main; the menu, the tray and the launch timer all call it there.
  'update:restart'
] as const satisfies readonly OperationName[]

/**
 * The one channel that travels the other way (#506): main sends the window a command. It lives here,
 * beside the operation names, because the preload must not load zod — the command schema does, and
 * a preload that imported `contract/commands.ts` would ship a validator into the sandbox.
 */
export const APP_COMMAND_CHANNEL = 'app:command'
