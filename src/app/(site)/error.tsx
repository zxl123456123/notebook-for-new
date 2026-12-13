'use client'

import { AccountSync } from './components/account-context'

export default function SiteError({ reset }: { reset: () => void }) {
  return (
    <section className="reading-page">
      <AccountSync view={null} renderId="error" />
      <h1>页面暂时无法打开</h1>
      <p>请重试，或回到首页。</p>
      <button type="button" data-press="primary" onClick={reset}><span className="press-face">重试</span></button>
      {' '}<a href="/">返回首页</a>
    </section>
  )
}
