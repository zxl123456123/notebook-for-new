import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { MotionField } from './components/motion-field'
import { SiteHeader } from './components/site-header'
import './site.css'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: { default: '堵威课题组 · 华东理工大学', template: '%s · 堵威课题组' },
  description: '华东理工大学堵威课题组的研究方向、代表工作、团队成员与组内科研资料。',
}

export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN" data-scroll-behavior="smooth">
      <body>
        <MotionField />
        <a className="skip-link" href="#main">跳到正文</a>
        <SiteHeader />
        <main className="site-main" id="main">{children}</main>
        <footer className="site-footer">
          <div className="footer-inner">
            <a className="footer-brand" href="/">堵威课题组</a>
            <span>华东理工大学 · 信息科学与工程学院</span>
            <a className="footer-admin" href="/admin">内容管理 <span aria-hidden="true">↗</span></a>
          </div>
        </footer>
      </body>
    </html>
  )
}
