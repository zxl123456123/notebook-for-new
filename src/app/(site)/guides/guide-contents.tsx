'use client'

import { useId, useState, type MouseEvent } from 'react'
import { flushSync } from 'react-dom'

export type GuideSection = { id: string; title: string; level: number }

export function GuideContents({ sections }: { sections: GuideSection[] }) {
  const [expanded, setExpanded] = useState(false)
  const [instant, setInstant] = useState(false)
  const listId = useId()

  function select(event: MouseEvent<HTMLAnchorElement>, id: string) {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    // Collapse before the browser scrolls, without waiting out the height transition.
    if (expanded) flushSync(() => { setInstant(true); setExpanded(false) })
    document.getElementById(id)?.focus({ preventScroll: true })
  }

  return (
    <nav className="guide-toc" aria-label="本文目录" data-expanded={expanded} data-instant={instant || undefined}>
      <h2>本文目录</h2>
      <button className="guide-toc-toggle" type="button" aria-expanded={expanded}
        aria-controls={listId} onClick={() => { setInstant(false); setExpanded(!expanded) }}>
        本文目录 <span>{sections.length} 节</span>
      </button>
      <div className="guide-toc-panel">
        <div className="guide-toc-clip">
      <ol id={listId}>{sections.map(section => (
        <li key={section.id} className={section.level > 2 ? 'guide-subsection' : undefined}>
          <a href={'#' + section.id} onClick={event => select(event, section.id)}>{section.title}</a>
        </li>
      ))}</ol>
        </div>
      </div>
    </nav>
  )
}
