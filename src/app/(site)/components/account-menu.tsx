'use client'

import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { useEffect, useId, useRef, useState } from 'react'
import { signOut } from '../login/actions'
import { loginHref } from '../login/destination'
import { useAccount, type AccountView } from './account-context'
import './account-menu.css'

const roles = { member: '成员', editor: '编辑', admin: '管理员' }

function shortEmail(email: string) {
  const name = Array.from(email.split('@', 1)[0])
  return name.length > 10 ? name.slice(0, 5).join('') + '…' + name.slice(-4).join('') : name.join('')
}

type AccountProps = { onNavigate: () => void }

export function AccountMenu({ onNavigate }: AccountProps) {
  const view = useAccount()
  const pathname = usePathname()
  const params = useSearchParams()
  if (!view) return null
  const query = params.size ? '?' + params : ''
  if (view.status === 'guest') {
    const path = /^\/guides\/\d+$/.test(pathname) ? '/guides' : pathname
    const record = path === '/archive' && params.get('record')
    const target = path + query + (record ? '#record-' + record : '')
    return (
      <Link className="member-link" href={loginHref(target)} prefetch={false}
        aria-current={pathname === '/login' ? 'page' : undefined} onClick={onNavigate}>
        成员登录 <span aria-hidden="true">→</span>
      </Link>
    )
  }

  return <SignedMenu key={[pathname + query, view.email, view.role].join('\n')} view={view} onNavigate={onNavigate} />
}

function SignedMenu({ view, onNavigate }: AccountProps & { view: Extract<AccountView, { status: 'signed' }> }) {
  const [open, setOpen] = useState(false)
  const menu = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const panelId = useId()
  const label = shortEmail(view.email)

  useEffect(() => {
    if (!open) return
    const events = new AbortController()
    const options = { capture: true, signal: events.signal }
    const close = () => setOpen(false)
    function closeOutside(event: Event) {
      if (event.target instanceof Node && !menu.current?.contains(event.target)) close()
    }
    // Handle the inner disclosure before the navigation's document listener.
    window.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      close()
      trigger.current?.focus()
    }, options)
    document.addEventListener('pointerdown', closeOutside, options)
    document.addEventListener('focusin', closeOutside, options)
    window.addEventListener('blur', close, { signal: events.signal })
    window.addEventListener('pageshow', close, options)
    window.addEventListener('popstate', close, options)
    window.matchMedia('(min-width: 861px)').addEventListener('change', close, options)
    return () => events.abort()
  }, [open])

  function leave() {
    setOpen(false)
    onNavigate()
  }

  return (
    <div className="account-menu" ref={menu}>
      <button type="button" ref={trigger} className="account-trigger" data-press="state"
        aria-expanded={open} aria-controls={open ? panelId : undefined} aria-label={`成员账号 ${label}`}
        onClick={() => setOpen(!open)}>
        <bdi>{label}</bdi>
      </button>
      {open && (
        <div className="account-panel" id={panelId}>
          <div className="account-identity">
            <bdi className="account-email">{view.email}</bdi>
            <span className="account-role">{roles[view.role]}</span>
          </div>
          <Link href="/login" prefetch={false} onClick={leave}>成员账号</Link>
          <a href="/login/recent" onClick={leave}>最近浏览</a>
          <a href="/login/history" onClick={leave}>登录记录</a>
          {view.canManage && <a href="/admin" onClick={leave}>内容管理 <span aria-hidden="true">↗</span></a>}
          <form action={signOut} onSubmit={onNavigate}>
            <button className="account-sign-out" data-press="state" type="submit">退出登录</button>
          </form>
        </div>
      )}
    </div>
  )
}
