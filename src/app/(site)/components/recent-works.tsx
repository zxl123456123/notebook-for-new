import type { ShowcaseDirection, ShowcaseWork } from './research-catalog'
import { RecentWorksList } from './recent-works-list'
import './direction-colors.css'
import './recent-works.css'

export function RecentWorks({ directions, papers }: { directions: ShowcaseDirection[]; papers: ShowcaseWork[] }) {
  const recentIds = new Set(papers.map(paper => paper.id))
  const topics = directions.flatMap(({ id, title, tone, works }) => {
    const paperIds = works.map(paper => paper.id).filter(paperId => recentIds.has(paperId))
    return paperIds.length ? [{ id, title, tone, paperIds }] : []
  })
  return (
    <section id="recent-papers" className="recent-works" aria-labelledby="papers-heading">
      <RecentWorksList papers={papers} topics={topics} />
    </section>
  )
}
