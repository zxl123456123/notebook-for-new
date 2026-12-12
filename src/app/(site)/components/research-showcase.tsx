'use client'

import type { ShowcaseDirection, ShowcaseWork } from './research-catalog'
import { ResearchPaperTable } from './research-paper-table'
import { useCatalogSelection } from './use-catalog-selection'
import './direction-colors.css'
import './research-showcase.css'

export type ResearchShowcaseProps = {
  directions: ShowcaseDirection[]
  papers: ShowcaseWork[]
  previewId?: number
}

export function ResearchShowcase({ directions, papers, previewId }: ResearchShowcaseProps) {
  const { selectedId, select, rememberSelection } = useCatalogSelection(directions, previewId)
  const selected = directions.find(direction => direction.id === selectedId)
  const visiblePapers = selected ? selected.works : papers
  const catalog = previewId === undefined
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
            <span role="status" aria-atomic="true">{`${selected?.title ?? '全部论文'} · ${visiblePapers.length} 篇`}</span>
            {selected && (
              <button type="button" aria-controls="rs-results" data-press="state" onClick={clearSelection}>
                全部论文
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
          ) : <p className="rs-empty">{selected ? '该方向暂无论文。' : '暂无已发布论文。'}</p>}
        </div>
      </div>
    </section>
  )
}
