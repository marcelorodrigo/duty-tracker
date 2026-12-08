import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import AppIcon from '~/components/AppIcon.vue'
import { ICONS, type IconName } from '~/icons'
import SOURCE from '../../src/renderer/src/icons?raw'

/**
 * The icon vocabulary (#600): one authored map from concept to lucide glyph, reached only through
 * `AppIcon`. The tests below reject the two plausible wrong implementations — a map that gained a
 * concept without a glyph, and an import that pulls the set instead of the named glyphs — and pin
 * the accessibility rule every icon-only control depends on.
 */
describe('the icon vocabulary', () => {
  it('draws a glyph for every concept', () => {
    for (const name of Object.keys(ICONS) as IconName[]) {
      const icon = mount(AppIcon, { props: { name } })

      expect(icon.find('svg').exists(), name).toBe(true)
      // A glyph with no children is an empty `<svg>`: the concept resolves, the drawing does not.
      expect(icon.element.children.length, name).toBeGreaterThan(0)
    }
  })

  it('refuses a name that is not a concept', () => {
    // @ts-expect-error — `save` has no row in the vocabulary, so it is not an icon name.
    const unknown: IconName = 'save'

    expect(unknown).toBe('save')
  })

  it('reaches lucide one glyph at a time, never the set', () => {
    const imports = [...SOURCE.matchAll(/import \{([^}]*)\} from '@lucide\/vue'/g)]

    // One barrel import is how per-icon imports are written; a namespace or default import would
    // bundle the set, and a second statement would let a glyph arrive unrelated to the map.
    expect(imports).toHaveLength(1)
    expect(SOURCE).not.toMatch(/import \* as/)

    const glyphs = (imports[0]?.[1] ?? '')
      .split(',')
      .map((glyph) => glyph.trim())
      .filter((glyph) => glyph !== '')

    // The vocabulary is the bundle: every import is a concept's glyph and every concept has one.
    expect(glyphs).toHaveLength(Object.keys(ICONS).length)
    expect(SOURCE).not.toMatch(/i-lucide-|@iconify-json/)
  })
})

describe('AppIcon', () => {
  it('stays out of the accessibility tree when it carries no label', () => {
    const icon = mount(AppIcon, { props: { name: 'create' } })

    expect(icon.attributes('aria-hidden')).toBe('true')
    expect(icon.attributes('aria-label')).toBeUndefined()
    expect(icon.attributes('role')).toBeUndefined()
  })

  it('takes a label, so an icon-only control can have an accessible name', () => {
    const icon = mount(AppIcon, { props: { name: 'delete', label: 'Delete incident' } })

    expect(icon.attributes('role')).toBe('img')
    expect(icon.attributes('aria-label')).toBe('Delete incident')
    expect(icon.attributes('aria-hidden')).toBeUndefined()
  })

  it('draws in currentColor, at stroke 2, at the size it is asked for', () => {
    const icon = mount(AppIcon, { props: { name: 'settings', size: 24 } })

    expect(icon.attributes('stroke')).toBe('currentColor')
    expect(icon.attributes('fill')).toBe('none')
    expect(icon.attributes('stroke-width')).toBe('2')
    expect(icon.attributes('width')).toBe('24')
    expect(icon.attributes('height')).toBe('24')
  })

  it('is 16 px when no size is asked for', () => {
    const icon = mount(AppIcon, { props: { name: 'settings' } })

    expect(icon.attributes('width')).toBe('16')
    expect(icon.attributes('height')).toBe('16')
    expect(icon.attributes('viewBox')).toBe('0 0 24 24')
  })
})
