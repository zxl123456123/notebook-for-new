import { redirect } from 'next/navigation'
import { loginEvents } from '@/activity/logins'
import { activityTime } from '@/activity/time'
import { AccountSnapshot } from '../../components/account-snapshot'
import { getSiteSession } from '../../session'
import { isPublicReading } from '../../site-entry'
import { ActivityGuard } from '../activity-guard'
import '../activity.css'

export const dynamic = 'force-dynamic'
export const metadata = { title: '登录记录', robots: { index: false } }

export default async function HistoryPage({ searchParams }: { searchParams: Promise<{ page?: string | string[] }> }) {
  const { payload, user } = await getSiteSession()
  if (!user || await isPublicReading()) redirect('/login')
  const raw = (await searchParams).page
  const page = typeof raw === 'string' && /^[1-9]\d{0,6}$/.test(raw) ? Number(raw) : 1
  const { events, more } = await loginEvents(payload, user, page)

  return (
    <ActivityGuard>
      <AccountSnapshot />
      <section className="activity" aria-labelledby="history-title">
        <a className="back-link" href="/login">← 成员账号</a>
        <h1 id="history-title">登录记录</h1>
        <p>仅自己可见。只保留最近 30 天成功登录的时间和入口，过期后自动清理。以下为上海时间。</p>
        {events.length ? (
          <ol>
            {events.map(({ at, source }, index) => (
              <li key={index}>
                <time dateTime={at.toISOString()}>{activityTime(at)}</time>
                <span>{source}</span>
              </li>
            ))}
          </ol>
        ) : <p className="empty-note">{page === 1 ? '暂无登录记录。' : '本页没有更多记录。'}</p>}
        {(page > 1 || more) && (
          <nav className="pagination" aria-label="登录记录分页">
            {page > 1 && <a href={`/login/history?page=${page - 1}`}>← 上一页</a>}
            <span>第 {page} 页</span>
            {more && <a href={`/login/history?page=${page + 1}`}>下一页 →</a>}
          </nav>
        )}
      </section>
    </ActivityGuard>
  )
}
