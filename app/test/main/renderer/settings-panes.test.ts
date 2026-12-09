import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * Settings' four panes and their layout consume the `App*` layer only (#612): no Nuxt UI tag and no
 * Nuxt UI import may survive in any of them.
 *
 * It is a source check rather than a render assertion, because a bare `UButton` renders as happily
 * as `AppButton` in a DOM suite; what has to hold is that the file names the wrapper. The renderer
 * cannot read its own files (no Node in the window), so the reading belongs here, with the other
 * architecture checks.
 */
const PAGES = join(dirname(fileURLToPath(import.meta.url)), '../../../src/renderer/src/pages')

const PANES = [
  'SettingsLayout.vue',
  'SettingsProfilePage.vue',
  'SettingsAllowancePage.vue',
  'SettingsFeedPage.vue',
  'SettingsDataPage.vue'
] as const

function vueFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name)

    if (entry.isDirectory()) {
      return vueFiles(path)
    }

    return entry.name.endsWith('.vue') ? [path] : []
  })
}

describe('Settings’ panes', () => {
  it.each(PANES)('%s names no Nuxt UI component', (file) => {
    const source = readFileSync(join(PAGES, file), 'utf8')

    expect(source.match(/<U[A-Z]\w*/g) ?? []).toEqual([])
  })

  it.each(PANES)('%s imports nothing from Nuxt UI', (file) => {
    const source = readFileSync(join(PAGES, file), 'utf8')

    expect(source).not.toMatch(/@nuxt\/ui/)
  })
})

describe('the one `Refresh`', () => {
  it('is the feed pane’s and no other screen’s', () => {
    const RENDERER = join(PAGES, '..')

    // A retry is `Try again`; `Refresh` is the feed's word for asking the source again.
    const labelled = vueFiles(RENDERER)
      .filter((file) => />\s*Refresh\s*</.test(readFileSync(file, 'utf8')))
      .map((file) => file.slice(file.lastIndexOf('/') + 1))

    expect(labelled).toEqual(['SettingsFeedPage.vue'])
  })
})
