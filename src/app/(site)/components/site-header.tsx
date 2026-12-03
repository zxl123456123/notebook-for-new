'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { useSlideIndicator } from './slide-indicator'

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
  const header = useRef<HTMLElement>(null)
  const nav = useRef<HTMLElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const slide = useSlideIndicator(
    nav,
    'a[aria-current="page"]:not(.member-link), a[aria-current="location"]:not(.member-link)',
    pathname,
  )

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
    <header className="site-header" ref={header} style={{ viewTransitionName: 'site-header' }}>
      <div className="header-inner">
        <Link className="site-brand" href="/" onClick={() => setExpanded(false)}>
          <span className="brand-symbol" aria-hidden="true"><i /><i /><i /></span>
          <span className="brand-type">堵威课题组</span>
        </Link>
        <button className="nav-toggle" type="button" aria-controls="main-navigation" aria-expanded={expanded}
          ref={trigger} onClick={() => setExpanded(!expanded)}>
          {expanded ? '收起导航' : '菜单'}
          <span className="menu-symbol" aria-hidden="true"><i /><i /><i /></span>
        </button>
        <nav id="main-navigation" aria-label="主导航" ref={nav}
          className={['main-nav', expanded ? 'expanded' : '', slide.box ? 'has-slide' : ''].filter(Boolean).join(' ')}>
          {slide.box && (
            <span className="slide-indicator" data-animate={slide.animate ? '' : undefined} aria-hidden="true" style={{
              width: slide.box.w, height: slide.box.h, transform: `translate3d(${slide.box.x}px, ${slide.box.y}px, 0)`,
            }} />
          )}
          <div className="main-nav-panel">
            {navigation.map(([label, href]) => (
              <Link key={href} href={href} onClick={() => setExpanded(false)}
                aria-current={pathname === href ? 'page' : href !== '/' && pathname.startsWith(href + '/') ? 'location' : undefined}>
                {label}
              </Link>
            ))}
            <Link className="member-link" href="/login" aria-current={pathname === '/login' ? 'page' : undefined}
              onClick={() => setExpanded(false)}>成员入口 <span aria-hidden="true">↗</span></Link>
          </div>
        </nav>
      </div>
    </header>
  )
}
