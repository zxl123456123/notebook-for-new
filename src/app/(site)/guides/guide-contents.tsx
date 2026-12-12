'use client'

import { useEffect, useId, useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
import { flushSync } from 'react-dom'

export type GuideSection = { id: string; title: string; level: number }

export function GuideContents({ sections }: { sections: GuideSection[] }) {
  const [expanded, setExpanded] = useState(false)
  const [currentId, setCurrentId] = useState<string | null>(null)
  const listId = useId()
  const toggleRef = useRef<HTMLButtonElement>(null)
  const listRef = useRef<HTMLOListElement>(null)
  const current = sections.find(section => section.id === currentId)

  useEffect(() => {
    const article = listRef.current?.closest('.guide-reading-grid')?.querySelector('.guide-text .markdown')
    if (!article) return
    const headings = Array.from(article.querySelectorAll<HTMLElement>('h1[id],h2[id],h3[id],h4[id],h5[id],h6[id]'))
    if (!headings.length) return
    let frame = 0

    const measure = () => {
      frame = 0
      const line = parseFloat(getComputedStyle(headings[0]).scrollMarginTop) + 1
      const viewport = document.documentElement.clientHeight
      const bounds = article.getBoundingClientRect()
      if (bounds.height > viewport && bounds.bottom <= viewport && headings[0].getBoundingClientRect().top <= line) {
        setCurrentId(headings[headings.length - 1].id)
        return
      }
      // Headings are in reading order. Find the last one above the anchor landing line.
      let low = 0
      let high = headings.length
      while (low < high) {
        const mid = Math.floor((low + high) / 2)
        if (headings[mid].getBoundingClientRect().top <= line) low = mid + 1
        else high = mid
      }
      setCurrentId(low ? headings[low - 1].id : null)
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(measure)
    }
    const observer = new ResizeObserver(schedule)
    observer.observe(article)
    const events = ['scroll', 'resize', 'pageshow', 'popstate', 'hashchange']
    events.forEach(event => window.addEventListener(event, schedule, { passive: true }))
    schedule()
    return () => {
      events.forEach(event => window.removeEventListener(event, schedule))
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [sections])

  useLayoutEffect(() => {
    const list = listRef.current
    if (!expanded || !list) return
    const item = list.querySelector('[aria-current="location"]')
    if (!item) {
      list.scrollTop = 0
      return
    }
    // Reveal the link within the menu without moving the document or its focus.
    const row = item.getBoundingClientRect()
    const top = list.getBoundingClientRect().top + list.clientTop
    const bottom = top + list.clientHeight
    if (row.top < top) list.scrollTop += row.top - top
    else if (row.bottom > bottom) list.scrollTop += row.bottom - bottom
  }, [expanded, currentId])

  function select(event: MouseEvent<HTMLAnchorElement>, id: string) {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    // Collapse before the browser scrolls to the native fragment destination.
    if (expanded) flushSync(() => setExpanded(false))
    document.getElementById(id)?.focus({ preventScroll: true })
  }

  return (
    <nav className="guide-toc" aria-label="本文目录" data-expanded={expanded}
      onKeyDown={event => {
        if (event.key !== 'Escape' || !expanded || !toggleRef.current?.getClientRects().length) return
        event.preventDefault()
        setExpanded(false)
        toggleRef.current.focus({ preventScroll: true })
      }}>
      <h2>本文目录</h2>
      <button className="guide-toc-toggle" type="button" aria-expanded={expanded} ref={toggleRef}
        aria-controls={listId} onClick={() => setExpanded(!expanded)}>
        本文目录 <span>{current?.title ?? `${sections.length} 节`}</span>
      </button>
      <ol id={listId} ref={listRef}>{sections.map(section => (
        <li key={section.id} className={section.level > 2 ? 'guide-subsection' : undefined}>
          <a href={'#' + section.id} aria-current={section.id === currentId ? 'location' : undefined}
            onClick={event => select(event, section.id)}>{section.title}</a>
        </li>
      ))}</ol>
    </nav>
  )
}
