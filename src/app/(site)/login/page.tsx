import type { Metadata } from 'next'
import { AccountSnapshot } from '../components/account-snapshot'
import { getSiteSession } from '../session'
import { signIn, signOut } from './actions'
import { resolveLoginTarget } from './destination'

export const metadata: Metadata = { title: '成员登录' }

const entries = {
  direct: { hint: '使用课题组提供的账号登录。', label: '返回首页' },
  archive: { hint: '登录后继续查看组内档案。', label: '返回首页' },
  library: { hint: '登录后继续使用科研资料。', label: '返回资料列表' },
  guides: { hint: '登录后继续阅读科研指南。', label: '返回指南目录' },
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[]; next?: string | string[] }>
}) {
  const { error, next } = await searchParams
  const { user } = await getSiteSession()

  const { destination, cancelHref, kind } = resolveLoginTarget(next)
  const entry = entries[kind]
  return (
    <section className="reading-page login-page" aria-labelledby="login-title">
      <AccountSnapshot />
      <header>
        <h1 id="login-title">{user ? '成员账号' : '成员登录'}</h1>
        <p>{user ? '当前登录账号为 ' + user.email + '。' : entry.hint}</p>
      </header>
      {user ? (
        <>
          {error === 'logout' && <p className="form-error" role="alert">暂时无法退出，请重试。</p>}
          <form action={signOut}>
            <button type="submit" data-press="primary"><span className="press-face">退出登录</span></button>
          </form>
        </>
      ) : (
        <>
          {error === 'credentials' && (
            <p className="form-error" role="alert">登录失败，请检查邮箱和密码后重试。</p>
          )}
          <form className="login-form" action={signIn}>
            {kind !== 'direct' && <input type="hidden" name="next" value={destination} />}
            <label htmlFor="email">邮箱</label>
            <input id="email" name="email" type="email" autoComplete="username" required />
            <label htmlFor="password">密码</label>
            <input id="password" name="password" type="password" autoComplete="current-password" required />
            <button type="submit" data-press="primary"><span className="press-face">登录</span></button>
          </form>
        </>
      )}
      <a className="back-link" href={cancelHref}><span aria-hidden="true">←</span>{entry.label}</a>
    </section>
  )
}
