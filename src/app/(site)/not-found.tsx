import { AccountSnapshot } from './components/account-snapshot'

export default function NotFoundPage() {
  return (
    <section className="reading-page">
      <AccountSnapshot />
      <h1>找不到这个页面</h1>
      <p>页面可能已移除，或当前账号没有查看权限。</p>
      <a href="/guides">返回科研指南</a>
    </section>
  )
}
