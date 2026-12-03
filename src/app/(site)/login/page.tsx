import type { Metadata } from 'next'
import { getSiteSession } from '../session'
import { signIn, signOut } from './actions'
import { loginDestination } from './destination'
import { PaperWash } from '../components/paper-wash'
import { SubmitButton } from './submit-button'

export const metadata: Metadata = { title: '成员登录' }

function entryContext(destination: string, direct: boolean) {
  if (direct) return { hint: '使用课题组提供的账号登录。', href: '/', label: '返回首页' }
  if (destination.startsWith('/archive')) {
    return { hint: '登录后继续查看组内档案。', href: '/', label: '返回首页' }
  }
  if (destination.startsWith('/library')) {
    const list = new URL(destination, 'https://site.invalid')
    list.searchParams.delete('mode')
    list.searchParams.delete('resource')
    return { hint: '登录后继续使用科研资料。', href: '/library' + list.search, label: '返回资料列表' }
  }
  return { hint: '登录后继续阅读科研指南。', href: destination, label: '返回指南目录' }
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[]; next?: string | string[] }>
}) {
  const { error, next } = await searchParams
  const { user } = await getSiteSession()

  const destination = loginDestination(next)
  const entry = entryContext(destination, !next)
  return (
    <section className="reading-page login-page" aria-labelledby="login-title">
      <PaperWash className="login-wash" />
      <header>
        <h1 id="login-title">{user ? '成员账号' : '成员登录'}</h1>
        <p>{user ? '当前登录账号为 ' + user.email + '。' : entry.hint}</p>
      </header>
      {user ? (
        <>
          {error === 'logout' && <p className="form-error" id="logout-error" role="alert">暂时无法退出，请重试。</p>}
          <form action={signOut}>
            <SubmitButton idle="退出登录" pending="正在退出…" />
          </form>
        </>
      ) : (
        <>
          <form className="login-form" action={signIn}>
            {error === 'credentials' && (
              <p className="form-error" id="login-error" role="alert">登录失败，请检查邮箱和密码后重试。</p>
            )}
            {next && <input type="hidden" name="next" value={destination} />}
            <label htmlFor="email">邮箱</label>
            <input id="email" name="email" type="email" autoComplete="username" required
              aria-invalid={error === 'credentials' || undefined} aria-describedby={error === 'credentials' ? 'login-error' : undefined} />
            <label htmlFor="password">密码</label>
            <input id="password" name="password" type="password" autoComplete="current-password" required
              aria-invalid={error === 'credentials' || undefined} aria-describedby={error === 'credentials' ? 'login-error' : undefined} />
            <SubmitButton idle="登录" pending="正在登录…" />
          </form>
        </>
      )}
      <a className="back-link" href={entry.href}><span aria-hidden="true">←</span>{entry.label}</a>
    </section>
  )
}
