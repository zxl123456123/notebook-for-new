'use client'

import { useState } from 'react'
import type { ShowcaseDirection, ShowcaseWork } from './research-catalog'
import { ResearchPaperTable } from './research-paper-table'
import './direction-colors.css'
import './research-showcase.css'

export type ResearchShowcaseProps = {
  directions: ShowcaseDirection[]
  papers: ShowcaseWork[]
  previewId?: number
}

export function ResearchShowcase({ directions, papers, previewId }: ResearchShowcaseProps) {
  const [selectedId, setSelectedId] = useState<number | null>(previewId ?? null)
  const selected = directions.find(direction => direction.id === selectedId)
  const visiblePapers = selected ? selected.works : papers
  const catalog = previewId === undefined
  const Heading = catalog ? 'h2' : 'h1'
  const titleId = catalog ? 'catalog-title' : 'work'

  return (
    <section id={catalog ? 'work' : 'research'} className={catalog ? 'rs-catalog' : 'rs-showcase'} aria-labelledby={titleId} onKeyDown={event => {
      if (event.key === 'Escape' && selected) {
        setSelectedId(null)
        document.getElementById(`rs-toggle-${selected.id}`)?.focus()
      }
    }}>
      <Heading className="rs-heading" id={titleId}>{catalog ? '论文目录' : '研究方向'}</Heading>
      <div className="rs-library">
        {directions.length > 0 && (
          <div className="rs-filters" role="group" aria-label="按研究方向筛选">
            {directions.map(direction => (
              <button type="button" id={`rs-toggle-${direction.id}`} key={direction.id}
                data-tone={direction.tone} aria-controls="rs-results"
                aria-pressed={selected?.id === direction.id}
                onClick={() => setSelectedId(selected?.id === direction.id ? null : direction.id)}>
                <span className="rs-chip"><i aria-hidden="true" /><span>{direction.title}</span></span>
              </button>
            ))}
          </div>
        )}
        <div id="rs-results">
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
