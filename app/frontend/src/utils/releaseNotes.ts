// Escape first so a compromised manifest cannot inject markup; anything outside this subset
// falls through as literal text.
export function renderReleaseNotes(source: string): string {
  if (source.trim() === '') {
    return ''
  }

  function escapeHtml(value: string): string {
    return value
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
  }

  function inline(value: string): string {
    const held: string[] = []
    const hold = (html: string): string => {
      held.push(html)

      return `\uE000${held.length - 1}\uE000`
    }

    let result = value.replace(/`([^`]+)`/g, (_, code: string) => hold(`<code>${code}</code>`))
    // The target is captured whole and only http(s) becomes a link, so a scheme like
    // javascript: stays literal text.
    result = result.replace(/\[([^\][]+)\]\(([^)\s]+)\)/g, (match, label: string, href: string) =>
      /^https?:/.test(href) ? hold(`<a href="${href}" rel="noopener noreferrer">${label}</a>`) : match
    )
    result = result
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>')

    return result.replace(/\uE000(\d+)\uE000/g, (_, index: string) => held[Number(index)] ?? '')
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

    const heading = /^(#{1,3})\s+(\S.*)$/.exec(line)
    if (heading !== null) {
      const level = (heading[1] ?? '').length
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

    const bullet = /^[-*]\s+(\S.*)$/
    const numbered = /^\d+\.\s+(\S.*)$/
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
      !/^#{1,3}\s/.test(lines[i] ?? '') &&
      !/^```/.test(lines[i] ?? '')
    ) {
      paragraph.push(lines[i] ?? '')
      i++
    }
    out.push(`<p>${inline(paragraph.join(' '))}</p>`)
  }

  return out.join('\n')
}
