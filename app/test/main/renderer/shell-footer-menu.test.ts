import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * The footer menu's motion contract (#677), read from `app.css` as text.
 *
 * The popup's rise, its shortened exit, the corner it grows from and the reduced-motion variant are
 * values a DOM suite cannot see: happy-dom applies no stylesheet. The renderer's behaviour suite
 * proves the markup and the focus lifecycle; this one pins the numbers the ticket fixed, so a
 * re-time or a lost `pointer-events` fails here rather than in the window.
 */
const CSS = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../../../src/renderer/src/assets/css/app.css'),
  'utf8'
)

function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, '')
}

/** The body of the block that opens at `open`, scanned to its balanced closing brace, folded. */
function bodyAt(source: string, open: number): string {
  let depth = 0

  for (let index = open; index < source.length; index++) {
    if (source[index] === '{') depth++
    else if (source[index] === '}' && --depth === 0) {
      return source.slice(open + 1, index).replace(/\s+/g, ' ').trim()
    }
  }

  throw new Error('unbalanced braces in app.css')
}

/** The declarations of the first rule whose selector list starts with `selector`, folded. */
function rule(selector: string): string {
  const source = stripComments(CSS)
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = new RegExp(`(?:^|\\n)${escaped}(?:\\s*,[^{}]*)?\\s*\\{`).exec(source)

  expect(match, `no rule for ${selector}`).not.toBeNull()

  return bodyAt(source, source.indexOf('{', match?.index ?? 0))
}

describe('the footer menu’s geometry (#677)', () => {
  it('keeps a 36 px footer row under the reserved update row', () => {
    const row = rule('.app-shell__footer-menu')

    expect(row).toContain('height: 36px')
    expect(row).toContain('align-items: center')
  })

  it('gives the sidebar a row for it in both modes', () => {
    expect(rule('.app-shell__sidebar-inner')).toContain(
      'grid-template-rows: auto minmax(0, 1fr) auto auto'
    )
    expect(rule('.app-shell__sidebar-inner--settings')).toContain(
      'grid-template-rows: minmax(0, 1fr) auto auto'
    )
  })
})

describe('the footer menu’s motion (#677)', () => {
  it('grows from the bottom-start corner over 180/120 ms', () => {
    const corner = rule('.app-menu--corner')

    expect(corner).toContain('transform-origin: bottom left')
    expect(corner).toContain('transition: transform 180ms ease-out, opacity 120ms ease-out')
  })

  it('starts 36 px low and transparent, so the menu rises into place', () => {
    const starting = rule('.app-menu--corner[data-starting-style]')

    expect(starting).toContain('opacity: 0')
    expect(starting).toContain('transform: translateY(36px)')
  })

  it('leaves in 150/120 ms without eating a click', () => {
    const ending = rule('.app-menu--corner[data-ending-style]')

    expect(ending).toContain('opacity: 0')
    expect(ending).toContain('pointer-events: none')
    expect(ending).toContain('transition: transform 150ms ease-out, opacity 120ms ease-out')
  })

  it('carries no translate at all under reduced motion', () => {
    const source = stripComments(CSS)
    const reduced = source.indexOf('@media (prefers-reduced-motion: reduce)')
    const block = bodyAt(source, source.indexOf('{', reduced))

    expect(block).toContain('transition: opacity 120ms ease-out')
    expect(block).toContain('transform: none')
    expect(block).not.toContain('translateY')
  })

  it('suppresses the hover wash until the pointer moves', () => {
    const entering = rule('.app-menu--corner[data-entering] .app-menu__item:is(:hover, [data-highlighted])')

    expect(entering).toContain('background: transparent')
  })

  it('drops the exit animation when the sidebar is being hidden', () => {
    const instant = rule('.app-menu--corner.app-menu--instant[data-ending-style]')

    expect(instant).toContain('transition: none')
    expect(instant).toContain('pointer-events: none')
  })
})
