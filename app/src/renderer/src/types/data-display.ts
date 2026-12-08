/**
 * The column anatomy of `AppDataDisplay` (#604), from `docs/design/data-display.md`: every column
 * carries a key, a label and an alignment, a figure column is right-aligned in Plex Mono tabular
 * figures, and a width is a fixed content width on the 4 px grid — never a percentage, because a
 * figure column does not grow because the window did.
 */
export interface DataDisplayColumn {
  key: string
  label: string
  width?: number
  align: 'start' | 'end'
  figure?: boolean
}

/** The display's one footer line: the label word and the amount it closes with. */
export interface DataDisplayTotal {
  label: string
  amount: string
}

/***
 * How a row is keyed: the name of the property that identifies it, or a function of the row for a
 * key a screen composes.
 */
export type DataDisplayRowKey<Row extends object> =
  | (keyof Row & string)
  | ((row: Row) => string | number)
