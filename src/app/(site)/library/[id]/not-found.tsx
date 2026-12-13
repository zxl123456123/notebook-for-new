import { AccountSnapshot } from '../../components/account-snapshot'

export default function UnavailableResource() {
  return (
    <section className="library-reading">
      <AccountSnapshot />
      <h1>这条资料目前不可用</h1>
      <p>请确认资料地址，或返回列表继续查阅。</p>
      <a className="back-link" href="/library">← 返回科研资料</a>
    </section>
  )
}
