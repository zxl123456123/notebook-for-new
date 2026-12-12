'use client'

import { useRef, useState } from 'react'
import type { ShowcaseDirection, ShowcaseWork } from './research-catalog'
import { filterPapers } from './research-paper'
import { ResearchPaperTable } from './research-paper-table'
import { useCatalogSelection } from './use-catalog-selection'
import './direction-colors.css'
import './research-showcase.css'

export type ResearchShowcaseProps = {
  directions: ShowcaseDirection[]
  papers: ShowcaseWork[]
  previewId?: number
}

function PaperSearch({ query, setQuery }: { query: string; setQuery: (query: string) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [composition, setComposition] = useState<string | null>(null)

  function clear() {
    setComposition(null)
    setQuery('')
    input.current?.focus()
  }

  return (
    <div className="rs-search">
      <label htmlFor="rs-query">检索论文</label>
      <div className="rs-search-field">
        <input id="rs-query" ref={input} type="text" autoComplete="off" aria-controls="rs-results"
          placeholder="题名、中文短题或一句话介绍" value={composition ?? query}
          onCompositionStart={event => setComposition(event.currentTarget.value)}
          onCompositionEnd={event => {
            setComposition(null)
            setQuery(event.currentTarget.value)
          }}
          onChange={event => {
            if (composition !== null) setComposition(event.currentTarget.value)
            else setQuery(event.currentTarget.value)
          }}
          onKeyDown={event => {
            if (event.key !== 'Escape') return
            event.stopPropagation()
            if (composition === null && !event.nativeEvent.isComposing) clear()
          }} />
        {query && <button type="button" data-press="state" onClick={clear}>清除关键词</button>}
      </div>
    </div>
  )
}

export function ResearchShowcase({ directions, papers, previewId }: ResearchShowcaseProps) {
  const { selection, select, setQuery, rememberSelection } = useCatalogSelection(directions, previewId)
  const selected = directions.find(direction => direction.id === selection.directionId)
  const catalog = previewId === undefined
  const source = selected?.works ?? papers
  const visiblePapers = catalog ? filterPapers(source, selection.query) : source
  const searching = Boolean(selection.query.trim())
  const emptyMessage = source.length ? '没有匹配的论文。' :
    selected && (!catalog || papers.length) ? '该方向暂无论文。' : '暂无已发布论文。'
  const Heading = catalog ? 'h2' : 'h1'
  const titleId = catalog ? 'catalog-title' : 'work'

  function clearSelection() {
    if (!selected) return
    select(null)
    document.getElementById(`rs-toggle-${selected.id}`)?.focus()
  }

  return (
    <section id={catalog ? 'work' : 'research'} className={catalog ? 'rs-catalog' : 'rs-showcase'} aria-labelledby={titleId} onKeyDown={event => {
      if (event.key === 'Escape') clearSelection()
    }}>
      <Heading className="rs-heading" id={titleId}>{catalog ? '论文目录' : '研究方向'}</Heading>
      <div className="rs-library">
        {catalog && <PaperSearch query={selection.query} setQuery={setQuery} />}
        {directions.length > 0 && (
          <div className="rs-filters" role="group" aria-label="按研究方向筛选">
            {directions.map(direction => (
              <button type="button" id={`rs-toggle-${direction.id}`} key={direction.id}
                data-tone={direction.tone} aria-controls="rs-results"
                aria-pressed={selected?.id === direction.id}
                onClick={() => selected?.id === direction.id ? clearSelection() : select(direction.id)}>
                <span className="rs-chip"><i aria-hidden="true" /><span>{direction.title}</span></span>
              </button>
            ))}
          </div>
        )}
        {catalog && (
          <div className="rs-result-summary">
            <span role="status" aria-atomic="true">
              {`${selected?.title ?? '全部论文'} · ${searching ? '匹配 ' : ''}${visiblePapers.length} 篇`}
            </span>
            {selected && (
              <button type="button" aria-controls="rs-results" data-press="state" onClick={clearSelection}>
                {searching ? '清除方向' : '全部论文'}
              </button>
            )}
          </div>
        )}
        <div id="rs-results" onClickCapture={catalog ? event => {
          if (event.button || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
          if (event.target instanceof Element && event.target.closest('a[href]')) rememberSelection()
        } : undefined}>
          {visiblePapers.length > 0 ? (
            <ResearchPaperTable key={selected?.id ?? 'all'} papers={visiblePapers}
              directions={selected ? undefined : directions}
              formalTitle={catalog} caption={selected ? `${selected.title}论文` : '全部已发布论文'} />
          ) : <p className="rs-empty">{emptyMessage}</p>}
        </div>
      </div>
    </section>
  )
}
