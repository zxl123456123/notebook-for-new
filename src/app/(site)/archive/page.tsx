import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import type { Archive } from '@/payload-types'
import { CountUp } from '../components/count-up'
import { PaperWash } from '../components/paper-wash'
import { SlideNav } from '../components/slide-indicator'
import { getSiteSession } from '../session'
import { kindLabel } from '../library/resource'
import { resourceHref } from '../library/return-link'
import { AlbumViewer } from './album-viewer'
import './archive.css'

export const metadata: Metadata = { title: '组内档案' }
type Query = { view?: string; page?: string; record?: string }
const archiveCalendar = new Intl.DateTimeFormat('en', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
})

function archiveDay(instant: string) {
  const parts = Object.fromEntries(archiveCalendar.formatToParts(new Date(instant)).map(part => [part.type, part.value]))
  return parts.year + '-' + parts.month + '-' + parts.day
}

function recordResources(record: Archive) {
  return (record.resources ?? []).filter(item => typeof item === 'object' && item !== null)
}

function MeetingRow({ record, day, open, source }: { record: Archive; day: string; open: boolean; source: string }) {
  const resources = recordResources(record)
  const anchor = 'record-' + record.id
  const returnUrl = source + '&record=' + record.id + '#' + anchor
  return (
    <details className="archive-meeting" id={anchor} open={open}>
      <summary>
        <time dateTime={day}>{day.slice(5).replace('-', '.')}</time>
        <strong>{record.title}</strong>
        <span className="archive-presenter">{record.presenter || '—'}</span>
        <span className="archive-file-count"><CountUp value={resources.length} /> 项</span>
        <span className="archive-chevron" aria-hidden="true" />
      </summary>
      {resources.length ? (
        <ul className="archive-files">{resources.map(item => (
          <li key={item.id}>
            <a href={resourceHref(item.id, returnUrl)}>
              <span className="archive-file-glyph" aria-hidden="true" />
              <span>{item.title}</span>
              <small>{item.mimeType === 'application/pdf' ? 'PDF' : kindLabel(item.kind)}</small>
              <span className="archive-file-arrow" aria-hidden="true">↗</span>
            </a>
          </li>
        ))}</ul>
      ) : <p className="archive-file-empty">暂无资料</p>}
    </details>
  )
}

export default async function ArchivePage({ searchParams }: { searchParams: Promise<Query> }) {
  const { view, page: requested, record: sourceRecord } = await searchParams
  const albums = view === 'albums'
  const tab = albums ? 'albums' : 'meetings'
  const page = typeof requested === 'string' && /^[1-9]\d{0,4}$/.test(requested) ? Number(requested) : 1
  const { payload, user } = await getSiteSession()
  const url = (n: number) => '/archive?view=' + tab + (n > 1 ? '&page=' + n : '')
  if (!user) redirect('/login?next=' + encodeURIComponent(url(page)))

  const records = await payload.find({
    collection: 'archives', user, overrideAccess: false, depth: 1,
    where: { kind: { equals: albums ? 'album' : 'meeting' } },
    page, limit: 8, sort: ['-date', '-id'],
  })
  const groups = new Map<string, { record: Archive; day: string }[]>()
  for (const record of records.docs) {
    const day = archiveDay(record.date)
    const year = day.slice(0, 4)
    const group = groups.get(year)
    if (group) group.push({ record, day })
    else groups.set(year, [{ record, day }])
  }
  const opened = records.docs.find(item => String(item.id) === sourceRecord)?.id
    ?? (page === 1 ? records.docs[0]?.id : undefined)

  return (
    <section className="group-archive" aria-labelledby="archive-title">
      <PaperWash className="archive-wash" />
      <header className="archive-mast">
        <h1 id="archive-title">组内档案</h1>
        {['admin', 'editor'].includes(user.role) && (
          <div className="archive-manage">
            <a className="text-link" href="/admin/collections/resources/create">上传原件 <span aria-hidden="true">↗</span></a>
            {' · '}
            <a className="text-link" href="/admin/collections/archives">管理档案 <span aria-hidden="true">↗</span></a>
          </div>
        )}
        <SlideNav className="archive-switch" label="档案分类" marker={tab} storageKey="seg-archive" selector="a[aria-current='page']">
          <Link href="/archive?view=meetings" prefetch={false} aria-current={!albums ? 'page' : undefined}>组会记录</Link>
          <Link href="/archive?view=albums" prefetch={false} aria-current={albums ? 'page' : undefined}>活动相册</Link>
        </SlideNav>
      </header>
      {Array.from(groups, ([year, items]) => (
        <section className="archive-year" key={year} aria-labelledby={'archive-year-' + year}>
          <header className="archive-year-heading">
            <h2 id={'archive-year-' + year}>{year} 年</h2>
            <span>{records.totalPages > 1 && '本页 '}<CountUp value={items.length} /> {albums ? '本相册' : '次组会'}</span>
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
              {items.map(({ record, day }) => <MeetingRow key={record.id} record={record} day={day} open={opened === record.id} source={url(page)} />)}
            </>
          )}
        </section>
      ))}
      {!records.docs.length && <p className="empty-note">
        {albums ? '当前页没有可查看的相册。' : '当前页没有可查看的组会记录。'}
        <a className="empty-action" href={albums ? '/archive?view=meetings' : '/archive?view=albums'}>{albums ? '查看组会记录' : '查看活动相册'}</a>
      </p>}
      {(records.totalPages > 1 || page > 1) && <nav className="pagination" aria-label="档案分页">
        {page > 1 && <a href={url(page <= records.totalPages ? page - 1 : 1)}>返回上一页</a>}
        {records.nextPage && <a href={url(records.nextPage)}>下一页 →</a>}
      </nav>}
    </section>
  )
}
