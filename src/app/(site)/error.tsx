'use client'

export default function SiteError({ reset }: { reset: () => void }) {
  return (
    <section className="reading-page">
      <h1>页面暂时无法打开</h1>
      <p>请重试，或回到首页。</p>
      <button type="button" data-press="primary" onClick={reset}><span className="press-face">重试</span></button>
      {' '}<a href="/">返回首页</a>
    </section>
  )
}
