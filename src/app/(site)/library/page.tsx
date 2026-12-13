import type { Metadata } from 'next'
import { AccountSnapshot } from '../components/account-snapshot'
import { loginHref } from '../login/destination'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Suspense } from 'react'
import { getSiteSession } from '../session'
import { isPublicReading } from '../site-entry'
import { ReaderFocus, ReaderLink, ReaderRetry, TopicDisclosure } from './reader-controls'
import { canEditResource, findResource, kindLabel, readLibraryTopics, topicLabel } from './resource'
import { ResourceForm } from './resource-form'
import { ResourceViewCount } from './resource-view-count'
import { ResourceReading } from './resource-reading'
import { resourceHref } from './return-link'
import { libraryHref, libraryPageSize, libraryState, libraryWhere, readableKinds, type LibrarySearch, type LibraryState, type LibraryTopicOption } from './search'

export const metadata: Metadata = { title: '科研资料' }

type SiteSession = Awaited<ReturnType<typeof getSiteSession>>

async function LibraryReaderContent({ id, state, session, topics, publicReading }: {
  id?: number
  state: LibraryState
  session: SiteSession
  topics: LibraryTopicOption[]
  publicReading: boolean
}) {
  const source = libraryHref({ ...state, mode: undefined })
  if (state.mode === 'note' || state.mode === 'link') {
    return (
      <div className="library-panel-content">
        <div className="library-form-heading">
          <h2>{state.mode === 'note' ? '写笔记' : '存链接'}</h2>
          <Link href={source} scroll={false}>取消</Link>
        </div>
        <ResourceForm key={`${session.user?.id}:${state.mode}`} initialKind={state.mode} source={source} topics={topics} />
      </div>
    )
  }
  if (!id) return <p className="empty-note">{state.mode === 'edit' ? '这条资料目前不可用。' : '选择一条资料后，正文会显示在这里。'}</p>
  let resource
  try {
    resource = await findResource(session, id, libraryWhere(state))
  } catch {
    return <div className="empty-note" role="status"><p>暂时无法读取资料。</p><ReaderRetry /></div>
  }
  if (!resource) return (
    <div className="empty-note" role="status">
      <p>这条资料目前不可用。</p>
      <span className="catalog-empty-links">
        {!publicReading && !session.user && state.resource && <Link href={loginHref(libraryHref(state))}>登录后重试</Link>}
        <Link href={libraryHref({ ...state, resource: undefined, mode: undefined })}>返回资料列表</Link>
      </span>
    </div>
  )
  const editable = canEditResource(resource, session.user)
  if (state.mode === 'edit') {
    if (!editable) return <p className="empty-note" role="status">这条资料目前不可用。</p>
    return (
      <div className="library-panel-content">
        <div className="library-form-heading">
          <h2>编辑资源</h2>
          <Link href={source} scroll={false}>取消</Link>
        </div>
        <ResourceForm key={`${session.user?.id}:${resource.id}`} resource={{
          id: resource.id, title: resource.title, kind: resource.kind, body: resource.body,
          externalUrl: resource.externalUrl, originalName: resource.originalName, topicRef: resource.topicRef,
          visibility: resource.visibility,
        }} source={source} topics={topics} />
      </div>
    )
  }
  return (
    <div className="library-panel-content">
      <ResourceReading resource={resource} readerID={session.user?.id} topic={topicLabel(resource.topicRef, topics)} recordView={state.resource === resource.id}
        editHref={!publicReading && editable ? libraryHref({ ...state, resource: id, mode: 'edit' }) : undefined} />
    </div>
  )
}

export default async function LibraryPage({ searchParams }: { searchParams: Promise<LibrarySearch> }) {
  const params = await searchParams
  const [session, publicReading] = await Promise.all([getSiteSession(), isPublicReading()])
  const topics = await readLibraryTopics(session)
  const { payload, user } = session
  const state = libraryState(params, topics)
  const singleColumn = process.env.LIBRARY_SINGLE_COLUMN === '1'
  if (!singleColumn && state.mode && !user) redirect(loginHref(libraryHref(state)))
  const listing = { q: state.q, kind: state.kind, topic: state.topic, page: state.page }
  const resources = await payload.find({
    collection: 'resources',
    where: { and: libraryWhere(listing) },
    select: { title: true, kind: true, topicRef: true, visibility: true, updatedAt: true, viewCount: true },
    sort: ['-updatedAt', '-id'],
    overrideAccess: false,
    user,
    limit: libraryPageSize,
    page: state.page,
    depth: 0,
  })
  if (singleColumn && (state.mode === 'note' || state.mode === 'link')) redirect(`/library/new?kind=${state.mode}`)
  if (singleColumn && state.resource && await findResource(session, state.resource, libraryWhere(listing))) {
    if (state.mode === 'edit') redirect(`/library/${state.resource}/edit`)
    redirect(resourceHref(state.resource, libraryHref(listing)))
  }

  const selectedID = state.resource ?? (params.resource === undefined && !state.mode ? resources.docs[0]?.id : undefined)
  const back = libraryHref(listing)
  const action = (mode: 'note' | 'link') => singleColumn ? `/library/new?kind=${mode}` : libraryHref({ ...state, mode })
  const hasFilters = Boolean(state.q || state.kind || state.topic)
  const currentTopic = topics.find(topic => topic.id === state.topic)
  const options = topics.map(({ id, name }) => ({ id, name, href: libraryHref({ ...listing, topic: id, page: 1 }) }))
  const readerRequested = params.resource !== undefined || state.mode !== undefined
  const showReader = !singleColumn && (resources.docs.length > 0 || readerRequested)

  return (
    <section className="library-index" aria-labelledby="library-title">
      <AccountSnapshot />
      <header className="library-heading">
        <h1 id="library-title">科研资料</h1>
        {!publicReading && (
          <div className="library-actions">
            {user ? (
              <>
                <Link className="library-cta" data-press="primary" href={action('note')} prefetch={false} scroll={singleColumn}>
                  <span className="press-face">写笔记</span>
                </Link>
                <Link className="library-button" href={action('link')} prefetch={false} scroll={singleColumn}>存链接</Link>
              </>
            ) : <Link className="library-button" href={loginHref(libraryHref(state))}>登录查看组内资料</Link>}
          </div>
        )}
      </header>

      <div className={showReader ? 'library-view' : 'library-view library-view--single'} data-reading={showReader && readerRequested}>
        <section className="library-results" aria-label="资料列表">
          <form className="library-search" action="/library" method="get" role="search" aria-label="搜索科研资料" key={`${state.q}:${state.kind}:${state.topic}`}>
            <input name="q" type="search" aria-label="搜索标题或正文" placeholder="搜索标题或正文" defaultValue={state.q} maxLength={120} />
            {state.topic && <input name="topic" type="hidden" value={state.topic} />}
            {state.kind && <input name="kind" type="hidden" value={state.kind} />}
            <button type="submit" data-press="primary"><span className="press-face">搜索</span></button>
          </form>
          <div className="library-filters">
            <nav className="library-types" aria-label="资料类型">
              {[{ value: undefined, label: '全部' }, ...readableKinds].map(({ value, label }) => (
                <Link href={libraryHref({ ...listing, kind: value === 'note' || value === 'link' ? value : undefined, page: 1 })}
                  prefetch={false} key={label} data-kind={value} aria-current={state.kind === value ? 'page' : undefined}>{label}</Link>
              ))}
            </nav>
            <TopicDisclosure name={currentTopic?.name ?? '全部主题'} current={state.topic} options={options}
              allHref={libraryHref({ ...listing, topic: undefined, page: 1 })} />
          </div>
          <div className="library-section-heading">
            <span>{resources.totalDocs} 项资料</span>
            {hasFilters && <Link href="/library" prefetch={false}>清除筛选</Link>}
          </div>
          {resources.docs.length ? (
            <ul className="library-list">
              {resources.docs.map(resource => {
                const titleID = `library-resource-${resource.id}`
                const topic = topicLabel(resource.topicRef, topics)
                return (
                  <li key={resource.id}>
                    <ReaderLink id={resource.id}
                      href={singleColumn ? resourceHref(resource.id, back) : libraryHref({ ...listing, resource: resource.id })}
                      current={!singleColumn && selectedID === resource.id && state.mode !== 'note' && state.mode !== 'link'}
                      labelledBy={titleID} standalone={singleColumn}>
                      <span className={'library-type-icon ' + resource.kind} data-kind={resource.kind} aria-hidden="true" />
                      <span className="library-list-title">
                        <strong id={titleID}>{resource.title}</strong>
                        <small>
                          <span>{[kindLabel(resource.kind), topic, resource.visibility === 'internal' ? '组内' : '公开'].filter(Boolean).join(' · ')}</span>
                          <ResourceViewCount id={resource.id} initialCount={resource.viewCount ?? 0} compact />
                        </small>
                      </span>
                      {singleColumn && <time dateTime={resource.updatedAt}>{resource.updatedAt.slice(0, 10)}</time>}
                    </ReaderLink>
                  </li>
                )
              })}
            </ul>
          ) : publicReading && !hasFilters && !resources.totalDocs ? (
            <p className="empty-note">
              暂无公开资料。
              <span className="catalog-empty-links">
                <a href="/about#work">浏览论文</a>
                <a href="/">返回首页</a>
              </span>
            </p>
          ) : <p className="empty-note">
            {state.page > resources.totalPages && resources.totalDocs > 0
              ? '这一页没有资料。' : hasFilters ? '没有找到符合条件的资料。' : '暂无可查看的资料。'}
          </p>}
          {state.page > 1 && state.page > resources.totalPages ? (
            <Link href={libraryHref({ ...listing, page: 1 })}>返回第一页</Link>
          ) : resources.totalPages > 1 && (
            <nav className="pagination" aria-label="资料分页">
              {resources.prevPage && <Link prefetch={false} href={libraryHref({ ...listing, page: resources.prevPage })}>← 上一页</Link>}
              <span>第 {resources.page} 页，共 {resources.totalPages} 页</span>
              {resources.nextPage && <Link prefetch={false} href={libraryHref({ ...listing, page: resources.nextPage })}>下一页 →</Link>}
            </nav>
          )}
        </section>
        {!singleColumn && <ReaderFocus selected={state.resource} open={readerRequested} />}
        {showReader && (
          <section className="library-reader" aria-label="阅读资料">
            <Link className="back-link library-mobile-back" href={back} scroll={false}>← 返回资料列表</Link>
            <Suspense key={`${selectedID}:${state.mode}:${back}`} fallback={<p className="empty-note" role="status">正在读取资料…</p>}>
              {params.resource !== undefined && !state.resource ? <p className="empty-note" role="status">这条资料目前不可用。</p>
                : <LibraryReaderContent id={selectedID} state={state} session={session} topics={topics} publicReading={publicReading} />}
            </Suspense>
          </section>
        )}
      </div>
    </section>
  )
}
