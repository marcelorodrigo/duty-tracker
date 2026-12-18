/**
 * The release notes subset renderer. Mirror of what the framework's own update window renders:
 * escape the source first, then convert paragraphs, headings (h1–h3), bold, italic, inline code,
 * fenced code blocks, bullet/numbered lists, GFM tables and `https?://` links. Anything outside
 * that subset falls through as literal text, so a compromised manifest cannot inject markup.
 */
export function renderReleaseNotes(source: string): string {
  if (source.trim() === '') {
    return ''
  }

  function escapeHtml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
  }

  function inline(value: string): string {
    return value
      .replace(/`([^`]+)`/g, (_, code: string) => `<code>${code}</code>`)
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>')
      .replace(
        /\[([^\]]+)\]\((https?:[^)]+)\)/g,
        '<a href="$2" rel="noopener noreferrer">$1</a>'
      )
  }

  const lines = escapeHtml(source).split(/\r?\n/)
  const out: string[] = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i] ?? ''

    if (/^```/.test(line)) {
      const block: string[] = []
      i++
      while (i < lines.length && !/^```/.test(lines[i] ?? '')) {
        block.push(lines[i] ?? '')
        i++
      }
      out.push(`<pre><code>${block.join('\n')}</code></pre>`)
      i++
      continue
    }

    const heading = /^(#{1,6})\s+(.+)$/.exec(line)
    if (heading !== null) {
      const level = Math.min((heading[1] ?? '').length, 3)
      out.push(`<h${level}>${inline(heading[2] ?? '')}</h${level}>`)
      i++
      continue
    }

    const next = lines[i + 1] ?? ''
    if (/^\|.*\|$/.test(line) && /^\|[\s:|-]+\|$/.test(next)) {
      const rows: string[] = [line]
      i += 2
      while (i < lines.length && /^\|.*\|$/.test(lines[i] ?? '')) {
        rows.push(lines[i] ?? '')
        i++
      }
      let table = '<table>'
      rows.forEach((row, index) => {
        const cells = (row.replace(/^\||\|$/g, '').split('|')).map((cell) => inline(cell.trim()))
        const tag = index === 0 ? 'th' : 'td'
        table += `<tr>${cells.map((cell) => `<${tag}>${cell}</${tag}>`).join('')}</tr>`
      })
      table += '</table>'
      out.push(table)
      continue
    }

    const bullet = /^[-*]\s+(.+)$/
    const numbered = /^\d+\.\s+(.+)$/
    if (bullet.test(line) || numbered.test(line)) {
      const ordered = numbered.test(line)
      const pattern = ordered ? numbered : bullet
      const items: string[] = []
      while (i < lines.length && pattern.test(lines[i] ?? '')) {
        items.push(`<li>${inline(pattern.exec(lines[i] ?? '')?.[1] ?? '')}</li>`)
        i++
      }
      const tag = ordered ? 'ol' : 'ul'
      out.push(`<${tag}>${items.join('')}</${tag}>`)
      continue
    }

    if (line.trim() === '') {
      i++
      continue
    }

    const paragraph: string[] = [line]
    i++
    while (
      i < lines.length &&
      (lines[i] ?? '').trim() !== '' &&
      !/^[-*]\s/.test(lines[i] ?? '') &&
      !/^\d+\.\s/.test(lines[i] ?? '') &&
      !/^\|.*\|$/.test(lines[i] ?? '') &&
      !/^#{1,6}\s/.test(lines[i] ?? '') &&
      !/^```/.test(lines[i] ?? '')
    ) {
      paragraph.push(lines[i] ?? '')
      i++
    }
    out.push(`<p>${inline(paragraph.join(' '))}</p>`)
  }

  return out.join('\n')
}
