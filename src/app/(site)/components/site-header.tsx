'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState, type ReactNode } from 'react'

const navigation = [
  ['首页', '/'],
  ['团队与研究', '/about'],
  ['毕业去向', '/alumni'],
  ['科研资料', '/library'],
  ['组内档案', '/archive'],
  ['科研指南', '/guides'],
] as const

export function SiteHeader({ publicReading, children }: { publicReading: boolean; children: ReactNode }) {
  const links = publicReading ? navigation.filter(([, href]) => href !== '/archive') : navigation
  const pathname = usePathname()
  const [expanded, setExpanded] = useState(false)
  const header = useRef<HTMLElement>(null)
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

  useEffect(() => {
    if (!expanded) return
    const events = new AbortController()
    const options = { capture: true, signal: events.signal }
    function closeOutside(event: Event) {
      if (event.target instanceof Node && !header.current?.contains(event.target)) setExpanded(false)
    }
    function onKey(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      setExpanded(false)
      if (event.target instanceof Node && header.current?.contains(event.target)) {
        event.preventDefault()
        trigger.current?.focus()
      }
    }
    document.addEventListener('pointerdown', closeOutside, options)
    document.addEventListener('focusin', closeOutside, options)
    document.addEventListener('keydown', onKey, options)
    window.addEventListener('blur', () => setExpanded(false), { signal: events.signal })
    return () => events.abort()
  }, [expanded])

  return (
    <header className="site-header" ref={header}>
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
          {links.map(([label, href]) => (
            <Link key={href} href={href} onClick={() => setExpanded(false)}
              aria-current={pathname === href ? 'page' : href !== '/' && pathname.startsWith(href + '/') ? 'location' : undefined}>
              {label}
            </Link>
          ))}
          {!publicReading && (
            <Link className="member-link" href="/login" aria-current={pathname === '/login' ? 'page' : undefined}
              onClick={() => setExpanded(false)}>成员入口 <span aria-hidden="true">↗</span></Link>
          )}
        </nav>
        {children}
      </div>
    </header>
  )
}
