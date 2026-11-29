import type { Metadata } from 'next'
import { getSiteSession } from '../session'
import { signIn, signOut } from './actions'

import { loginDestination } from './destination'

export const metadata: Metadata = { title: '成员登录' }

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[]; next?: string | string[] }>
}) {
  const { error, next } = await searchParams
  const { user } = await getSiteSession()

  return (
    <section className="reading-page login-page" aria-labelledby="login-title">
      <h1 id="login-title">{user ? '成员账号' : '成员登录'}</h1>
      {user ? (
        <>
          <p>当前登录账号为 {user.email}。</p>
          {error === 'logout' && <p className="form-error" role="alert">暂时无法退出，请重试。</p>}
          <form action={signOut}>
            <button type="submit">退出登录</button>
          </form>
        </>
      ) : (
        <>
          <p>使用课题组提供的账号登录。</p>
          {error === 'credentials' && (
            <p className="form-error" role="alert">登录失败，请检查邮箱和密码后重试。</p>
          )}
          <form className="login-form" action={signIn}>
            <input type="hidden" name="next" value={loginDestination(next)} />
            <label htmlFor="email">邮箱</label>
            <input id="email" name="email" type="email" autoComplete="username" required />
            <label htmlFor="password">密码</label>
            <input id="password" name="password" type="password" autoComplete="current-password" required />
            <button type="submit">登录</button>
          </form>
        </>
      )}
      <a className="back-link" href="/library">← 返回科研资料</a>
    </section>
  )
}
