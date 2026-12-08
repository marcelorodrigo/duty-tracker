import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  CalendarOff,
  CalendarRange,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Clock,
  Coins,
  Download,
  FileQuestion,
  FileText,
  History,
  Info,
  Pencil,
  Plus,
  Radio,
  RefreshCw,
  Settings,
  Trash2,
  TriangleAlert,
  X
} from '@lucide/vue'
import type { LucideIcon } from '@lucide/vue'

/**
 * The icon vocabulary of `docs/design/wrappers.md` § The icon vocabulary: one authored map from
 * concept to lucide glyph. It is the only place a glyph is named, and `AppIcon`'s `name` is a key of
 * it, so a concept without a glyph fails to compile and a glyph without a concept does not exist.
 *
 * A new concept needs a row in the document before it needs a line here. Glyphs arrive by name
 * because the map is the whole bundle: nothing here reaches the set.
 */
export const ICONS = {
  /** The current period: the source list's `Current`, the tray's period label. */
  currentPeriod: Clock,
  /** The ledger of periods: the source list's `Periods`. */
  periods: CalendarRange,
  /** Settings, and its `⌘,`. */
  settings: Settings,
  /** Create a period, log an incident, fill the allowance grid's empty slot. */
  create: Plus,
  /** Edit a period, edit an incident. */
  edit: Pencil,
  /** Delete, and every confirmation's destructive button. */
  delete: Trash2,
  /** Retry a failed read, refresh the feed, check for updates. */
  refresh: RefreshCw,
  /** A staged update, in the update notice and in Settings → Data. */
  update: Download,
  /** The status badge of a period that is running now. */
  periodActive: Radio,
  /** The status badge of a period that starts later. */
  periodScheduled: CalendarClock,
  /** The status badge of a period that is over. */
  periodEnded: History,
  /** A standby day at the 15-hour ceiling. */
  cappedStandbyDay: TriangleAlert,
  /** A holiday, in the holidays column and the holiday sheet. */
  holiday: CalendarOff,
  /** An incident, in the `Incidents` segment and the incident sheet. */
  incident: FileText,
  /** Earnings, in the `Earnings` segment and the pinned total's label. */
  earnings: Coins,
  /** The report, in the `Report` segment and the walk. */
  report: ClipboardList,
  /** An inline informational strip. */
  information: Info,
  /** A dead address, in the not-found panel. */
  notFound: FileQuestion,
  /** Disclosure a reader opens: a select, a collapsed section. */
  chevronDown: ChevronDown,
  /** Disclosure that opens sideways: the row's `…` menu. */
  chevronRight: ChevronRight,
  /** Close a sheet, dismiss a toast. */
  close: X,
  /** The walk's `Back`. */
  back: ArrowLeft,
  /** The walk's `Next`. */
  forward: ArrowRight
} as const satisfies Record<string, LucideIcon>

/** A concept in the vocabulary. A name that is not a key does not compile. */
export type IconName = keyof typeof ICONS

/** The four sizes the design draws a glyph at. */
export type IconSize = 16 | 20 | 24 | 32
