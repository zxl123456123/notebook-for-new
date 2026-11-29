import { publicUrl } from './team-profile'
import './team-works.css'

type Work = {
  id?: string | null
  title: string
  summary?: string | null
  url?: string | null
  year?: string | number | null
  direction?: string | null
  venue?: string | null
}

const directionOrder = ['大规模优化', '工业过程优化', '鲁棒优化', '进化计算']

function publicationYear(value: Work['year']) {
  const match = /^(\d{4})年?$/.exec(String(value ?? '').trim())
  return match ? Number(match[1]) : -1
}

function PaperList({ works, compact = false }: { works: Work[]; compact?: boolean }) {
  return (
    <ol className="paper-list" role="list">
      {works.map((work, index) => {
        const url = publicUrl(work.url)
        const Row = url ? 'a' : 'div'
        const year = String(work.year ?? '').trim()
        const description = (compact && work.direction?.trim()) || work.venue?.trim()
        return (
          <li key={work.id ?? index}>
            <Row className="paper-row" href={url}>
              <svg className="paper-file" viewBox="0 0 36 43" fill="none" aria-hidden="true" focusable="false">
                <path d="M3 1.5h20.5L33 11v30.5H3z" fill="var(--card)" stroke="currentColor" />
                <path d="M23.5 1.5V11H33" fill="#eddbcb" stroke="currentColor" strokeLinejoin="round" />
                <path d="M8 10h8m-8 4h11" stroke="currentColor" strokeWidth="1.5" />
                <path d="M8 27c4 0 4-7 8-7s5 10 11 3M8 31c4 0 4-7 8-7s5 10 11 3" stroke="#a36041" strokeWidth="1.3" strokeLinecap="round" />
                <path d="M8 35h14" stroke="currentColor" opacity=".45" />
              </svg>
              <span className="paper-entry">
                <span className="paper-title" dir="auto">{work.title}</span>
                {(year || description) && (
                  <span className="paper-meta">
                    {year && <span className="paper-year">{year}</span>}
                    {year && description && <span className="paper-meta-separator"> · </span>}
                    {description && <span className="paper-description">{description}</span>}
                  </span>
                )}
              </span>
              {url && <span className="paper-arrow" aria-hidden="true">↗</span>}
            </Row>
            {!compact && work.summary?.trim() && (
              <details className="paper-summary">
                <summary>简介</summary>
                <p>{work.summary}</p>
              </details>
            )}
          </li>
        )
      })}
    </ol>
  )
}

function GroupedPaperList({ works }: { works: Work[] }) {
  const groups = new Map<string, Work[]>(directionOrder.map(direction => [direction, []]))
  const unclassified: Work[] = []
  for (const work of works) {
    const direction = work.direction?.trim()
    if (!direction) {
      unclassified.push(work)
      continue
    }
    const entries = groups.get(direction)
    if (entries) entries.push(work)
    else groups.set(direction, [work])
  }
  const populatedGroups = [...groups].filter(([, entries]) => entries.length > 0)
  if (!populatedGroups.length) return <PaperList works={unclassified} />

  return (
    <div className="paper-groups">
      {populatedGroups.map(([direction, entries], index) => (
        <details className="paper-group" key={direction} open={index === 0}>
          <summary>
            <span className="paper-direction">{direction}</span>
            <span className="paper-count">{entries.length} 篇</span>
            <span className="paper-toggle" aria-hidden="true" />
          </summary>
          <PaperList works={entries} />
        </details>
      ))}
      {unclassified.length > 0 && <PaperList works={unclassified} />}
    </div>
  )
}

export function TeamWorks({ works, compact = false }: { works: Work[]; compact?: boolean }) {
  if (!works.length) return null
  const sortedWorks = [...works].sort((a, b) => publicationYear(b.year) - publicationYear(a.year))
  return (
    <section className="team-works" id="work" aria-labelledby="works-title">
      <div className="editorial-heading paper-heading">
        <h2 id="works-title">代表作</h2>
        {compact && <a className="papers-all" href="/about#work">查看全部 <span aria-hidden="true">→</span></a>}
      </div>
      {compact ? (
        <PaperList works={sortedWorks.slice(0, 3)} compact />
      ) : (
        <GroupedPaperList works={sortedWorks} />
      )}
    </section>
  )
}
