'use client'

import Link from 'next/link'
import { useState } from 'react'
import type { ShowcaseDirection, ShowcaseWork } from './research-catalog'

type RecentTopic = Pick<ShowcaseDirection, 'id' | 'title' | 'tone'> & { paperIds: number[] }

function PaperRow({ paper, topics }: { paper: ShowcaseWork; topics: RecentTopic[] }) {
  const [expanded, setExpanded] = useState(false)
  const summaryId = `paper-summary-${paper.id}`
  const content = <>
    <span className="pub-year">{paper.year || '—'}</span>
    <span className="pub-core">
      <strong dir="auto">{paper.shortTitle}</strong>
      {paper.venue && <cite dir="auto">{paper.venue}</cite>}
      {topics.length > 0 && <span className="pub-topics">
        {topics.map(topic => <span key={topic.id} className="pub-topic" data-tone={topic.tone}>{topic.title}</span>)}
      </span>}
    </span>
    {paper.url && <span className="pub-arrow" aria-hidden="true">↗</span>}
  </>
  return <li>
    <div className="pub-actions">
      {paper.url ? <a className="pub-row" href={paper.url} target="_blank" rel="noopener noreferrer"
        aria-label={`${paper.shortTitle}，打开论文原文（新标签页）`}>{content}</a> : <div className="pub-row">{content}</div>}
      {paper.summary && <button type="button" className="pub-disclosure" aria-expanded={expanded}
        aria-controls={summaryId} aria-label={`${expanded ? '收起' : '展开'}《${paper.shortTitle}》简介`}
        onClick={() => setExpanded(!expanded)}>
        {expanded ? '收起' : '简介'} <span aria-hidden="true">{expanded ? '−' : '＋'}</span>
      </button>}
    </div>
    {paper.summary && <p className="pub-summary" id={summaryId} hidden={!expanded} dir="auto">{paper.summary}</p>}
  </li>
}

export function RecentWorksList({ papers, topics }: { papers: ShowcaseWork[]; topics: RecentTopic[] }) {
  const [topicId, setTopicId] = useState<number | null>(null)
  const selected = topics.find(topic => topic.id === topicId)
  const visible = selected ? papers.filter(paper => selected.paperIds.includes(paper.id)) : papers
  return <>
    <div className="recent-heading">
      <h2 id="papers-heading">研究近作</h2>
      <Link className="papers-all" href="/about#work">全部论文 <span aria-hidden="true">→</span></Link>
      {topics.length > 0 && <div className="pub-filters rs-filters" role="group" aria-label="按研究方向筛选近作">
        <button type="button" aria-pressed={!selected} onClick={() => setTopicId(null)}>
          <span className="rs-chip">全部</span>
        </button>
        {topics.map(topic => <button type="button" key={topic.id} data-tone={topic.tone}
          aria-pressed={selected?.id === topic.id} onClick={() => setTopicId(topic.id)}>
          <span className="rs-chip"><i aria-hidden="true" />{topic.title}</span>
        </button>)}
      </div>}
    </div>
    {visible.length === 0 ? <p>暂无已发布论文。</p> : <ol className="pub-list">
      {visible.map(paper => <PaperRow key={paper.id} paper={paper}
        topics={topics.filter(topic => topic.paperIds.includes(paper.id))} />)}
    </ol>}
  </>
}
