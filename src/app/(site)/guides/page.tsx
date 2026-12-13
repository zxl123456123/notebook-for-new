import type { Metadata } from 'next'
import { AccountSnapshot } from '../components/account-snapshot'
import { loginHref } from '../login/destination'
import type { Where } from 'payload'
import { getSiteSession } from '../session'
import { isPublicReading } from '../site-entry'
import { guideHref, guideSearch, type GuideSearch } from './search'

export const metadata: Metadata = { title: '科研指南' }

export default async function GuidesPage({ searchParams }: { searchParams: Promise<GuideSearch> }) {
  const { query, page } = guideSearch(await searchParams)
  const [{ payload, user }, publicReading] = await Promise.all([getSiteSession(), isPublicReading()])
  const filters: Where[] = [{ _status: { equals: 'published' } }]

  if (query) {
    // Payload wraps PostgreSQL contains terms in an ILIKE pattern.
    const term = query.replace(/[\\%_]/g, '\\$&')
    filters.push({ or: [{ title: { contains: term } }, { body: { contains: term } }] })
  }

  const guides = await payload.find({
    collection: 'guides',
    where: { and: filters },
    select: { title: true, visibility: true },
    sort: ['-createdAt', '-id'],
    draft: false,
    overrideAccess: false,
    user,
    limit: 12,
    page,
    depth: 0,
  })

  return (
    <section className="guide-catalog" aria-labelledby="page-title">
      <AccountSnapshot />
      <header className="guide-head">
        <h1 id="page-title">科研指南</h1>
        <form className="guide-search" action="/guides" method="get" role="search">
          <label>
            <input type="search" name="q" aria-label="搜索指南标题或正文" placeholder="搜索标题或正文" defaultValue={query} maxLength={120} />
          </label>
          <button type="submit" data-press="primary"><span className="press-face">搜索</span></button>
        </form>
      </header>
      <div className="guide-catalog-body">
        <div className="guide-rail">
          <h2>{query ? '搜索结果' : '指南目录'}</h2>
          <span>{guides.totalDocs} 篇</span>
          {query && <a href="/guides">清除搜索</a>}
          {!publicReading && !user && <a href={loginHref(guideHref(query, page))}>组内指南登录 <span aria-hidden="true">→</span></a>}
        </div>
        <div>
          {guides.docs.length ? (
            <ul className="guide-list">
              {guides.docs.map(guide => (
                <li key={guide.id}>
                  <a href={guideHref(query, page, guide.id)}>
                    <i className="guide-book" aria-hidden="true" />
                    <span className="guide-name">{guide.title}</span>
                    {guide.visibility === 'internal' && <small className="guide-scope">组内</small>}
                    <span className="guide-arrow" aria-hidden="true">→</span>
                  </a>
                </li>
              ))}
            </ul>
          ) : publicReading && !query && !guides.totalDocs ? (
            <p className="guide-empty">
              暂无公开指南。
              <span className="catalog-empty-links">
                <a href="/about#work">浏览论文</a>
                <a href="/">返回首页</a>
              </span>
            </p>
          ) : (
            <p className="guide-empty">
              {guides.totalDocs ? '这一页没有指南。' : query ? '没有找到可查看的指南。' : '目前没有可查看的指南。'}
            </p>
          )}
          {page > 1 && page > guides.totalPages ? (
            <a href={guideHref(query, 1)}>返回第一页</a>
          ) : guides.totalPages > 1 && (
            <nav className="pagination" aria-label="指南分页">
              {guides.prevPage && <a href={guideHref(query, guides.prevPage)}>← 上一页</a>}
              <span>第 {guides.page} 页，共 {guides.totalPages} 页</span>
              {guides.nextPage && <a href={guideHref(query, guides.nextPage)}>下一页 →</a>}
            </nav>
          )}
        </div>
      </div>
    </section>
  )
}
