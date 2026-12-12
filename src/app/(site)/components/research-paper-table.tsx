import { useState } from 'react'
import type { ShowcaseDirection, ShowcaseWork } from './research-catalog'
import { paperDoi } from './research-paper'

type Topic = Pick<ShowcaseDirection, 'id' | 'title' | 'tone'>

function CopyDoi({ doi, title }: { doi: string; title: string }) {
  const [status, setStatus] = useState<'idle' | 'copying' | 'copied' | 'manual'>('idle')

  async function copy() {
    if (status === 'copying') return
    try {
      if (!window.isSecureContext || !navigator.clipboard?.writeText) {
        setStatus('manual')
        return
      }
      setStatus('copying')
      await navigator.clipboard.writeText(doi)
      setStatus('copied')
    } catch {
      setStatus('manual')
    }
  }

  return (
    <div className="rs-doi">
      <button type="button" data-press="state" onClick={copy} aria-disabled={status === 'copying'}
        aria-label={`复制 DOI：${title}`}>复制 DOI</button>
      <span aria-live="polite">
        {status === 'copied' && '已复制'}
        {status === 'manual' && '请手动复制 DOI'}
      </span>
      {status === 'manual' && (
        <textarea readOnly value={doi} rows={2} aria-label={`DOI：${title}`} onFocus={event => event.currentTarget.select()} />
      )}
    </div>
  )
}

function PaperActions({ paper }: { paper: ShowcaseWork }) {
  const doi = paperDoi(paper.url)
  if (!paper.summary && !doi) return null
  return (
    <div className="rs-paper-actions">
      {paper.summary && (
        <details>
          <summary data-press="state" aria-label={`简介：${paper.shortTitle}`}>简介</summary>
          <div className="rs-paper-intro">
            {paper.shortTitle !== paper.title && <strong>{paper.shortTitle}</strong>}
            <p>{paper.summary}</p>
          </div>
        </details>
      )}
      {doi && <CopyDoi key={doi} doi={doi} title={paper.shortTitle} />}
    </div>
  )
}

function topicsByPaper(directions: ShowcaseDirection[]) {
  const topics = new Map<number, Topic[]>()
  for (const direction of directions) {
    for (const work of direction.works) {
      const assigned = topics.get(work.id)
      if (assigned) assigned.push(direction)
      else topics.set(work.id, [direction])
    }
  }
  return topics
}

type PaperTableProps = {
  papers: ShowcaseWork[]
  directions?: ShowcaseDirection[]
  caption: string
  formalTitle?: boolean
}

export function ResearchPaperTable({ papers, directions, caption, formalTitle = false }: PaperTableProps) {
  const topics = directions && topicsByPaper(directions)
  return (
    <table className="rs-paper-table" data-topics={Boolean(topics)}>
      <caption className="rs-sr">{caption}</caption>
      <thead>
        <tr>
          <th scope="col">论文</th>
          {topics && <th scope="col">方向</th>}
          <th scope="col">期刊 / 会议</th>
          <th scope="col">年份</th>
        </tr>
      </thead>
      <tbody>
        {papers.map(paper => {
          const title = formalTitle ? paper.title : paper.shortTitle
          return (
            <tr key={paper.id}>
              <th scope="row">
                {paper.url && !paper.draftOnly ? (
                  <a href={paper.url} dir="auto" target={formalTitle ? undefined : '_blank'}
                    rel={formalTitle ? undefined : 'noopener noreferrer'}
                    aria-label={formalTitle ? undefined : `阅读论文：${title}（新标签页）`}>
                    {title}
                  </a>
                ) : <span dir="auto">{title}</span>}
                {paper.draftOnly && <small className="rs-draft">待发布</small>}
                {formalTitle && !paper.draftOnly && <PaperActions paper={paper} />}
              </th>
              {topics && (
                <td className="rs-topics">
                  {topics.get(paper.id)?.map(topic => (
                    <span className="rs-badge" data-tone={topic.tone} key={topic.id}>{topic.title}</span>
                  ))}
                </td>
              )}
              <td className="rs-venue">
                <span className="rs-mobile-label" aria-hidden="true">期刊 / 会议</span>
                <cite>{paper.venue || '—'}</cite>
              </td>
              <td className="rs-year">{paper.year || '—'}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
