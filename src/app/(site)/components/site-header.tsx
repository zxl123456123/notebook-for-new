'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'

const navigation = [
  ['首页', '/'],
  ['团队与研究', '/about'],
  ['毕业去向', '/alumni'],
  ['科研资料', '/library'],
  ['组内档案', '/archive'],
  ['科研指南', '/guides'],
] as const

export function SiteHeader() {
  const pathname = usePathname()
  const [expanded, setExpanded] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const close = () => setExpanded(false)
    const desktop = window.matchMedia('(min-width: 861px)')
    desktop.addEventListener('change', close)
    window.addEventListener('pageshow', close)
    window.addEventListener('popstate', close)
    return () => {
      desktop.removeEventListener('change', close)
      window.removeEventListener('pageshow', close)
      window.removeEventListener('popstate', close)
    }
  }, [])

  return (
    <header className="site-header" onKeyDown={(event) => {
      if (event.key === 'Escape' && expanded) {
        setExpanded(false)
        trigger.current?.focus()
      }
    }}>
      <div className="header-inner">
        <Link className="site-brand" href="/" onClick={() => setExpanded(false)}>
          <span className="brand-symbol" aria-hidden="true"><i /><i /><i /></span>
          <span className="brand-type">堵威课题组</span>
        </Link>
        <button className="nav-toggle" type="button" aria-controls="main-navigation" aria-expanded={expanded}
          ref={trigger} onClick={() => setExpanded(!expanded)}>
          {expanded ? '收起导航' : '菜单'}<span className="menu-symbol" aria-hidden="true" />
        </button>
        <nav id="main-navigation" aria-label="主导航" className={expanded ? 'main-nav expanded' : 'main-nav'}>
          {navigation.map(([label, href]) => (
            <Link key={href} href={href} onClick={() => setExpanded(false)}
              aria-current={pathname === href ? 'page' : href !== '/' && pathname.startsWith(href + '/') ? 'location' : undefined}>
              {label}
            </Link>
          ))}
          <Link className="member-link" href="/login" aria-current={pathname === '/login' ? 'page' : undefined}
            onClick={() => setExpanded(false)}>成员入口 <span aria-hidden="true">↗</span></Link>
        </nav>
      </div>
    </header>
  )
}
