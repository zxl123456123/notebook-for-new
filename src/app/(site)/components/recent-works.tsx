import type { ShowcaseDirection, ShowcaseWork } from './research-catalog'
import './direction-colors.css'
import './recent-works.css'

export function RecentWorks({ directions, papers }: { directions: ShowcaseDirection[]; papers: ShowcaseWork[] }) {
  return (
    <section id="recent-papers" className="recent-works" aria-labelledby="papers-heading">
      <div className="recent-heading">
        <h2 id="papers-heading">研究近作</h2>
        <a className="papers-all" href="/about#work">全部论文 <span aria-hidden="true">→</span></a>
      </div>
      {papers.length === 0 ? <p>暂无已发布论文。</p> : (
        <ol className="pub-list">
          {papers.map(paper => {
            const topics = directions.filter(direction => direction.works.some(work => work.id === paper.id))
            const content = <>
              <span className="pub-year">{paper.year || '—'}</span>
              <span className="pub-core">
                <strong dir="auto">{paper.shortTitle}</strong>
                {paper.venue && <cite dir="auto">{paper.venue}</cite>}
              </span>
              {topics.length > 0 && <span className="pub-topics">
                {topics.map(topic => <span key={topic.id} className="pub-topic" data-tone={topic.tone}>{topic.title}</span>)}
              </span>}
              {paper.url && <span className="pub-arrow" aria-hidden="true">↗</span>}
            </>
            return (
              <li key={paper.id}>
                {paper.url ? (
                  <a className="pub-row" href={paper.url} target="_blank" rel="noopener noreferrer"
                    aria-label={`${paper.shortTitle}，打开论文原文（新标签页）`}>
                    {content}
                  </a>
                ) : <div className="pub-row">{content}</div>}
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
