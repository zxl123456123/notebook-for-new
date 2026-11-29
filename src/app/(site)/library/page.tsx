import { libraryKinds, libraryTopics } from '@/library/model'
import type { Metadata } from 'next'
import Image from 'next/image'
import type { Where } from 'payload'
import { getSiteSession } from '../session'
import { kindLabel, topicLabel } from './resource'
import { resourceHref } from './return-link'

export const metadata: Metadata = { title: '科研资料' }

const shelfImages = { writing: 'writing', research: 'algorithm', meetings: 'lecture', onboarding: 'topic', tools: 'template', life: 'web' } as const

type LibrarySearch = Partial<Record<'q' | 'topic' | 'kind' | 'page', string | string[]>>

function libraryHref(query: string, topic?: string, kind?: string, page = 1) {
  const params = new URLSearchParams()
  if (query) params.set('q', query)
  if (topic) params.set('topic', topic)
  if (kind) params.set('kind', kind)
  if (page > 1) params.set('page', String(page))
  const search = params.toString()
  return search ? `/library?${search}` : '/library'
}

export default async function LibraryPage({ searchParams }: { searchParams: Promise<LibrarySearch> }) {
  const params = await searchParams
  const query = typeof params.q === 'string' ? params.q.replaceAll('\0', '').trim().slice(0, 120) : ''
  const topic = libraryTopics.find((option) => option.value === params.topic)?.value
  const kind = libraryKinds.find((option) => option.value === params.kind)?.value
  const page = typeof params.page === 'string' && /^[1-9]\d{0,5}$/.test(params.page) ? Number(params.page) : 1
  const filters: Where[] = []

  if (query) {
    // Payload wraps the term in a PostgreSQL ILIKE pattern.
    const term = query.replace(/[\\%_]/g, '\\$&')
    filters.push({ or: [{ title: { contains: term } }, { body: { contains: term } }] })
  }
  if (topic) filters.push({ topic: { equals: topic } })
  if (kind) filters.push({ kind: { equals: kind } })

  const { payload, user } = await getSiteSession()
  const resources = await payload.find({
    collection: 'resources',
    where: filters.length ? { and: filters } : undefined,
    select: { title: true, kind: true, topic: true, visibility: true, updatedAt: true },
    sort: ['-updatedAt', '-id'],
    overrideAccess: false,
    user,
    limit: 12,
    page,
    depth: 0,
  })

  return (
    <section className="library-index" aria-labelledby="library-title">
      <header className="library-heading">
        <h1 id="library-title">科研资料</h1>
        <form className="library-search" action="/library" method="get" role="search" aria-label="搜索科研资料" key={`${query}:${topic}:${kind}`}>
          <span className="library-query">
            <input name="q" type="search" aria-label="搜索标题或正文" placeholder="搜索标题或正文" defaultValue={query} maxLength={120} />
          </span>
          {topic && <input name="topic" type="hidden" value={topic} />}
          <select name="kind" aria-label="资料类型" defaultValue={kind ?? ''}>
            <option value="">全部类型</option>
            {libraryKinds.map(({ label, value }) => <option key={value} value={value}>{label}</option>)}
          </select>
          <button type="submit">搜索</button>
        </form>
      </header>

      <nav className="library-topics" aria-label="主题">
        <ul>
          <li><a aria-current={!topic ? 'page' : undefined} href={libraryHref(query, undefined, kind)}>全部主题</a></li>
          {libraryTopics.map(({ label, value }) => (
            <li key={value}>
              <a aria-current={topic === value ? 'page' : undefined} href={libraryHref(query, value, kind)}>
                <Image src={'/shelf-' + shelfImages[value] + '.webp'} width={31} height={31} alt="" />
                <span>{label}</span>
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <section className="library-results" aria-labelledby="library-results-title">
        <div className="library-section-heading">
          <h2 id="library-results-title">{topic ? topicLabel(topic) : query || kind ? '搜索结果' : '全部资料'}</h2>
          <span>{resources.totalDocs} 项</span>
          {(query || kind || topic) && <a href="/library">清除筛选</a>}
          {user ? (
            <a className="library-heading-link" href="/library/new">收录资源 <span aria-hidden="true">↗</span></a>
          ) : (
            <a className="library-heading-link" href="/login?next=%2Flibrary">登录查看组内资料 <span aria-hidden="true">↗</span></a>
          )}
        </div>
        {resources.docs.length ? (
          <ul className="library-list">
            {resources.docs.map((resource) => (
              <li key={resource.id}>
                <a aria-labelledby={`library-resource-${resource.id}`} href={resourceHref(resource.id, libraryHref(query, topic, kind, page))}>
                  <span className={'library-type-icon ' + resource.kind} aria-hidden="true" />
                  <span className="library-list-title">
                    <strong id={`library-resource-${resource.id}`}>{resource.title}</strong>
                    <small>{kindLabel(resource.kind)} · {topicLabel(resource.topic)} · {resource.visibility === 'internal' ? '组内' : '公开'}</small>
                  </span>
                  <time dateTime={resource.updatedAt}>{resource.updatedAt.slice(0, 10)}</time>
                  <span className="library-row-arrow" aria-hidden="true">→</span>
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="empty-note">
            {page > resources.totalPages && resources.totalDocs > 0
              ? '这一页没有资料。'
              : query || kind || topic ? '没有找到符合条件的资料。' : '暂无可查看的资料。'}
          </p>
        )}
        {page > 1 && page > resources.totalPages ? (
          <a href={libraryHref(query, topic, kind)}>返回第一页</a>
        ) : resources.totalPages > 1 && (
          <nav className="pagination" aria-label="资料分页">
            {resources.prevPage && <a href={libraryHref(query, topic, kind, resources.prevPage)}>← 上一页</a>}
            <span>第 {resources.page} 页，共 {resources.totalPages} 页</span>
            {resources.nextPage && <a href={libraryHref(query, topic, kind, resources.nextPage)}>下一页 →</a>}
          </nav>
        )}
      </section>
    </section>
  )
}
