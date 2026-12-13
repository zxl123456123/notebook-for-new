import type { Metadata } from 'next'
import { AccountSnapshot } from '../components/account-snapshot'
import { redirect } from 'next/navigation'
import type { Archive } from '@/payload-types'
import { getSiteSession } from '../session'
import { kindLabel } from '../library/resource'
import { resourceHref } from '../library/return-link'
import { AlbumViewer } from './album-viewer'
import { ResourceLink } from './resource-link'
import { archiveDay, archiveHref, archiveState, archiveWhere } from './search'
import './archive.css'

export const metadata: Metadata = { title: '组内档案' }
type Query = Record<string, string | string[] | undefined>

function MeetingSearch({ state }: { state: Extract<ReturnType<typeof archiveState>, { view: 'meetings' }> }) {
  return (
    <form className="archive-search" action="/archive" method="get" role="search" aria-label="查找组会">
      <input type="hidden" name="view" value="meetings" />
      <label>汇报人或主题
        <input type="search" name="q" defaultValue={state.q} maxLength={120} placeholder="输入姓名或主题关键词" />
      </label>
      <label>开始日期<input type="date" name="start" defaultValue={state.start} /></label>
      <label>结束日期<input type="date" name="end" defaultValue={state.end} /></label>
      <div className="archive-search-actions">
        <button type="submit" data-press="primary"><span className="press-face">搜索</span></button>
        {(state.error || state.q || state.start || state.end) && <a href="/archive?view=meetings">清除筛选</a>}
      </div>
      {state.error && <p role="alert" className="form-error">{state.error}</p>}
    </form>
  )
}

function recordResources(record: Archive) {
  return (record.resources ?? []).filter(item => typeof item === 'object' && item !== null)
}

function MeetingRow({ record, day, open, source }: { record: Archive; day: string; open: boolean; source: string }) {
  const resources = recordResources(record)
  const anchor = 'record-' + record.id
  return (
    <details className="archive-meeting" id={anchor} open={open}>
      <summary>
        <time dateTime={day}>{day.slice(5).replace('-', '.')}</time>
        <strong>{record.title}</strong>
        <span className="archive-presenter">{record.presenter || '—'}</span>
        <span className="archive-file-count">{resources.length} 项</span>
        <span className="archive-chevron" aria-hidden="true" />
      </summary>
      {resources.length ? (
        <ul className="archive-files">{resources.map(item => (
          <li key={item.id}>
            <ResourceLink href={resourceHref(item.id, source)} source={source}>
              <span className="archive-file-glyph" aria-hidden="true" />
              <span>{item.title}</span>
              <small>{item.mimeType === 'application/pdf' ? 'PDF' : kindLabel(item.kind)}</small>
              <span className="archive-file-arrow" aria-hidden="true">↗</span>
            </ResourceLink>
          </li>
        ))}</ul>
      ) : <p className="archive-file-empty">暂无资料</p>}
    </details>
  )
}

export default async function ArchivePage({ searchParams }: { searchParams: Promise<Query> }) {
  const state = archiveState(await searchParams)
  const { page } = state
  const albums = state.view === 'albums'
  const filtered = !albums && Boolean(state.q || state.start || state.end)
  const { payload, user } = await getSiteSession()
  if (!user) {
    const next = state.error === undefined ? archiveHref(state) : '/archive?view=meetings'
    redirect('/login?next=' + encodeURIComponent(next))
  }

  const url = (n: number, record?: number) => {
    if (state.error !== undefined) return '/archive?view=meetings'
    return archiveHref(albums ? { ...state, page: n } : { ...state, page: n, record })
  }
  const records = state.error === undefined ? await payload.find({
    collection: 'archives', user, overrideAccess: false, depth: 1,
    where: archiveWhere(state),
    page, limit: 8, sort: ['-date', '-id'],
  }) : null
  const totalPages = records?.totalPages ?? 0
  const groups = new Map<string, { record: Archive; day: string }[]>()
  for (const record of records?.docs ?? []) {
    const day = archiveDay(record.date)
    const year = day.slice(0, 4)
    const group = groups.get(year)
    if (group) group.push({ record, day })
    else groups.set(year, [{ record, day }])
  }
  const opened = records?.docs.find(item => !albums && item.id === state.record)?.id
    ?? (page === 1 ? records?.docs[0]?.id : undefined)

  return (
    <section className="group-archive" aria-labelledby="archive-title">
      <AccountSnapshot />
      <header className="archive-mast">
        <h1 id="archive-title">组内档案</h1>
        {['admin', 'editor'].includes(user.role) && (
          <div className="archive-manage">
            <a className="text-link" href="/admin/collections/resources/create">上传原件 <span aria-hidden="true">↗</span></a>
            {' · '}
            <a className="text-link" href="/admin/collections/archives">管理档案 <span aria-hidden="true">↗</span></a>
          </div>
        )}
        <nav className="archive-switch" aria-label="档案分类">
          <a href="/archive?view=meetings" aria-current={!albums ? 'page' : undefined}>组会记录</a>
          <a href="/archive?view=albums" aria-current={albums ? 'page' : undefined}>活动相册</a>
        </nav>
      </header>
      {!albums && <MeetingSearch state={state} />}
      {filtered && records && records.totalDocs > 0 && (
        <p className="archive-matches">找到 {records.totalDocs} 次组会</p>
      )}
      {Array.from(groups, ([year, items]) => (
        <section className="archive-year" key={year} aria-labelledby={'archive-year-' + year}>
          <header className="archive-year-heading">
            <h2 id={'archive-year-' + year}>{year} 年</h2>
            <span>{totalPages > 1 && '本页 '}{items.length} {albums ? '本相册' : '次组会'}</span>
          </header>
          {albums ? (
            <div className="archive-albums">{items.map(({ record, day }) => (
              <article key={record.id} id={'record-' + record.id}>
                <AlbumViewer title={record.title} date={day} photos={recordResources(record).flatMap(item =>
                  item.filename && item.mimeType?.startsWith('image/') ? [{
                    id: item.id, title: item.title, src: '/api/resources/file/' + encodeURIComponent(item.filename),
                  }] : [])} />
              </article>
            ))}</div>
          ) : (
            <>
              <div className="archive-columns" aria-hidden="true">
                <span>日期</span><span>组会主题</span><span>汇报人</span><span>资料</span>
              </div>
              {items.map(({ record, day }) => <MeetingRow key={record.id} record={record} day={day} open={opened === record.id} source={url(page, record.id)} />)}
            </>
          )}
        </section>
      ))}
      {records && !records.docs.length && <p className="empty-note">
        {albums ? '当前页没有可查看的相册。' : records.totalDocs ? '这一页没有组会记录。'
          : filtered ? '没有找到符合条件的组会，请调整关键词或日期。' : '暂无组会记录。'}
      </p>}
      {records && (totalPages > 1 || page > 1) && <nav className="pagination" aria-label="档案分页">
        {page > totalPages ? <a href={url(1)}>返回第一页</a> : <>
          {page > 1 && <a href={url(page - 1)}>返回上一页</a>}
          <span>第 {page} 页，共 {totalPages} 页</span>
          {records.nextPage && <a href={url(records.nextPage)}>下一页 →</a>}
        </>}
      </nav>}
    </section>
  )
}
