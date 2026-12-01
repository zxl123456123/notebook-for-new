import type { ShowcaseDirection, ShowcaseWork } from './research-catalog'

type Topic = Pick<ShowcaseDirection, 'id' | 'title' | 'tone'>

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
