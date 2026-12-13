import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { changeRecent, recentReads, type RecentChange } from '@/activity/recent'
import { activityTime } from '@/activity/time'
import { sameRequestOrigin } from '@/app/request-origin'
import { AccountSnapshot } from '../../components/account-snapshot'
import { kindLabel } from '../../library/resource'
import { libraryID } from '../../library/search'
import { getSiteSession } from '../../session'
import { isPublicReading } from '../../site-entry'
import { ActivityGuard } from '../activity-guard'
import '../activity.css'

export const dynamic = 'force-dynamic'
export const metadata = { title: '最近浏览', robots: { index: false } }

export default async function RecentPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { payload, user } = await getSiteSession()
  if (!user || await isPublicReading()) redirect('/login')
  const owner = user.id
  const reads = await recentReads(payload, user)
  const { error } = await searchParams

  async function update(data: FormData) {
    'use server'
    const request = new Request('http://localhost', { headers: await headers() })
    if (!sameRequestOrigin(request) || await isPublicReading()) redirect('/login')
    const current = await getSiteSession()
    if (!current.user || current.user.id !== owner) redirect('/login')
    const command = data.get('action')
    const id = libraryID(data.get('remove'))
    const change: RecentChange | undefined = id ? { remove: id }
      : command === 'enable' || command === 'disable' || command === 'clear' ? command : undefined
    if (!change) redirect('/login/recent?error=change')
    try {
      await changeRecent(current.payload, current.user, change)
    } catch {
      redirect('/login/recent?error=change')
    }
    redirect('/login/recent')
  }

  return (
    <ActivityGuard>
      <AccountSnapshot />
      <section className="activity" aria-labelledby="recent-title">
        <a className="back-link" href="/login">← 成员账号</a>
        <h1 id="recent-title">最近浏览</h1>
        <p>开启后，在不同设备登录同一账号，就能找回最近 30 天主动打开的资料。最多保存 50 条，仅自己可见。</p>
        {error === 'change' && <p role="alert">操作未完成，请重试。</p>}
        <form action={update}>
          {reads === null ? (
            <button type="submit" name="action" value="enable">开启最近浏览</button>
          ) : (
            <>
              <div className="activity-tools">
                <span>已开启 · 上海时间</span>
                {reads.length > 0 && <button type="submit" name="action" value="clear">清空记录</button>}
                <button type="submit" name="action" value="disable">关闭并清空</button>
              </div>
              {reads.length ? (
                <ol>
                  {reads.map(read => (
                    <li key={read.id}>
                      <a href={`/library/${read.id}`}>
                        <strong>{read.title}</strong>
                        <small>{kindLabel(read.kind)} · <time dateTime={read.at.toISOString()}>{activityTime(read.at)}</time></small>
                      </a>
                      <button type="submit" name="remove" value={read.id} aria-label={`移除「${read.title}」`}>移除</button>
                    </li>
                  ))}
                </ol>
              ) : <p className="empty-note">还没有浏览记录。<a href="/library">浏览科研资料</a></p>}
            </>
          )}
        </form>
      </section>
    </ActivityGuard>
  )
}
