'use client'

import { Fragment, useState, useSyncExternalStore } from 'react'
import type { ShowcaseDirection, ShowcaseWork } from './research-catalog'
import './research-showcase.css'

const narrowQuery = '(max-width: 760px)'
function listenWidth(notify: () => void) {
  const media = window.matchMedia(narrowQuery)
  media.addEventListener('change', notify)
  return () => media.removeEventListener('change', notify)
}

function PaperLink({ work, cover = false }: { work: ShowcaseWork; cover?: boolean }) {
  const content = <>
    <svg width="19" height="24" viewBox="0 0 24 28" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <path d="M4 2.5h10l6 6v17H4zM14 3v6h6M8 14h8M8 18h8M8 22h5" strokeLinejoin="round" />
    </svg>
    <span>{cover && <small>代表作</small>}{cover ? work.shortTitle : '阅读论文'}</span>
  </>
  if (work.draftOnly || !work.url) return <span className="rs-draft">{work.draftOnly ? '待发布' : '暂无原文'} · {work.shortTitle}</span>
  return <a className="rs-paper-link" href={work.url} target="_blank" rel="noopener noreferrer"
    aria-label={`阅读论文：${work.shortTitle}（新标签页）`}>{content}</a>
}

export function ResearchShowcase({ directions, previewId }: { directions: ShowcaseDirection[]; previewId?: number }) {
  const [open, setOpen] = useState<number | null>(previewId ?? null)
  const [all, setAll] = useState(false)
  const narrow = useSyncExternalStore(listenWidth, () => window.matchMedia(narrowQuery).matches, () => false)
  const columns = narrow ? 2 : 4
  const selected = directions.findIndex(item => item.id === open && item.works.length > 0)
  const active = directions[selected]
  const end = Math.min(directions.length - 1, (Math.floor(selected / columns) + 1) * columns - 1)
  const workCount = new Set(directions.flatMap(item => item.works.map(work => work.id))).size
  return <section id="research" className="rs-showcase" aria-labelledby="rs-heading" onKeyDown={event => {
    if (event.key === 'Escape' && active) {
      setOpen(null)
      setAll(false)
      document.getElementById(`rs-toggle-${active.id}`)?.focus()
    }
  }}>
    <header className="rs-title" id="work"><h1 id="rs-heading">研究方向与代表作</h1><span>{directions.length} 个方向　/　{workCount} 项关联成果</span></header>
    {!directions.length && <p>研究方向整理中。</p>}
    <div className="rs-grid">{directions.map((direction, index) => {
      const first = direction.works[0]
      const expanded = direction.id === active?.id
      const label = <><span className="rs-cap"><strong>{direction.title}</strong>{first && <i aria-hidden="true" />}</span>
        <span className="rs-summary">{direction.summary}</span></>
      return <Fragment key={direction.id}>
        <article className="rs-cover" data-open={expanded}>
          {first ? <button className="rs-toggle" type="button" id={`rs-toggle-${direction.id}`} aria-expanded={expanded}
            aria-controls={expanded ? 'rs-results' : undefined} onClick={() => { setOpen(expanded ? null : direction.id); setAll(false) }}>
            {label}</button> : <div>{label}</div>}
          {first && <div className="rs-cover-paper"><PaperLink work={first} cover /></div>}
        </article>
        {active && index === end && <section className="rs-results" id="rs-results" aria-labelledby="rs-results-title">
          <header className="rs-results-head"><h2 id="rs-results-title">{active.title} · {all ? '全部成果' : '精选成果'}</h2>
            {active.works.length > active.featuredCount && <button className="rs-more" type="button" aria-expanded={all} onClick={() => setAll(!all)}>
              {all ? '仅看精选' : `查看全部 ${active.works.length} 项`}</button>}</header>
          <div className="rs-works" key={active.id}>{(all ? active.works : active.works.slice(0, active.featuredCount)).map(work => (
            <article key={work.id} className="rs-work">
              <small>{[work.year, work.venue].filter(Boolean).join('　/　')}</small>
              <h3>{work.shortTitle}</h3>{work.summary && <p>{work.summary}</p>}
              <PaperLink work={work} />
            </article>
          ))}</div>
        </section>}
      </Fragment>
    })}</div>
  </section>
}
