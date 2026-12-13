import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import type { ReactNode } from 'react'
import { AccountProvider, AdminLink } from './components/account-context'
import { getAccountView } from './components/account-snapshot'
import { isReadingTheme, readingCookie } from './components/reading-preference'
import { ThemeSwitch } from './components/reading-theme-control'
import { SiteHeader } from './components/site-header'
import { isPublicReading } from './site-entry'
import { PressFeedback } from '../press-feedback'
import '../ui-theme.css'
import './site.css'
import '../press-feedback.css'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: { default: '堵威课题组 · 华东理工大学', template: '%s · 堵威课题组' },
  description: '华东理工大学堵威课题组的研究方向、代表工作、团队成员与组内科研资料。',
}

export default async function SiteLayout({ children }: { children: ReactNode }) {
  const publicReading = await isPublicReading()
  const value = (await cookies()).get(readingCookie)?.value
  const theme = isReadingTheme(value) ? value : 'dark'
  const site = (
    <>
      <a className="skip-link" href="#main">跳到正文</a>
      <SiteHeader publicReading={publicReading}><ThemeSwitch initial={theme} /></SiteHeader>
      <main className="site-main" id="main">{children}</main>
      <footer className="site-footer">
        <div className="footer-inner">
          <a className="footer-brand" href="/">堵威课题组</a>
          <span>华东理工大学 · 信息科学与工程学院</span>
          {!publicReading && <AdminLink />}
        </div>
      </footer>
    </>
  )
  return (
    <html lang="zh-CN" data-reading-theme={theme}>
      <body>
        <PressFeedback />
        {publicReading ? site : <AccountProvider initial={await getAccountView()}>{site}</AccountProvider>}
      </body>
    </html>
  )
}
