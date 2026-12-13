'use client'

import type { User } from '@/payload-types'
import { useRouter } from 'next/navigation'
import { createContext, useCallback, useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react'

export type AccountView =
  | { status: 'guest' }
  | { status: 'signed'; email: string; role: User['role']; canManage: boolean }

const Account = createContext<AccountView | null>(null)
const Commit = createContext<((view: AccountView | null, id: string) => void) | null>(null)
export const accountInvalidation = 'notebook-account-change'
const catalogRestores = new WeakSet<PageTransitionEvent>()

export function useAccount() {
  return useContext(Account)
}

export function AccountSync({ view, renderId }: { view: AccountView | null; renderId: string }) {
  const commit = useContext(Commit)
  useLayoutEffect(() => { commit?.(view, renderId) }, [commit, view, renderId])
  return null
}

export function AdminLink() {
  const account = useAccount()
  if (account?.status !== 'signed' || !account.canManage) return null
  return <a className="footer-admin" href="/admin">内容管理 <span aria-hidden="true">↗</span></a>
}

// The published catalog already refreshes on a document-cache restore.
export function markCatalogRestore(event: PageTransitionEvent) {
  catalogRestores.add(event)
}

const address = () => location.pathname + location.search

// A storage refresh can unmount a private reader and mount it again after
// sign-in. It is still the same visit, even after the pending mask clears.
let recheckingAddress = ''

export function isAccountRecheck() {
  return document.documentElement.hasAttribute('data-account-pending') || recheckingAddress === address()
}

export function AccountProvider({ initial, children }: { initial: AccountView; children: ReactNode }) {
  const router = useRouter()
  const [view, setView] = useState<AccountView | null>(initial)
  const [retry, setRetry] = useState(false)
  const current = useRef(initial)
  const visited = useRef(new Set<string>())
  const lastId = useRef('')
  const lastURL = useRef('')
  const pending = useRef('')
  const anchor = useRef('')
  const refreshTimer = useRef<number | undefined>(undefined)
  const retryTimer = useRef<number | undefined>(undefined)
  const remoteChange = useRef(false)
  const invalidatedWhilePending = useRef(false)

  const clear = useCallback(() => {
    window.clearTimeout(refreshTimer.current)
    window.clearTimeout(retryTimer.current)
    pending.current = ''
    invalidatedWhilePending.current = false
    delete document.documentElement.dataset.accountPending
    setRetry(false)
  }, [])

  const mask = useCallback(() => {
    document.documentElement.dataset.accountPending = ''
    setView(null)
    window.clearTimeout(retryTimer.current)
    retryTimer.current = window.setTimeout(() => setRetry(true), 8000)
  }, [])

  const confirm = useCallback((restore?: PageTransitionEvent) => {
    const target = address()
    if (pending.current === target) return
    pending.current = target
    anchor.current = location.hash
    mask()
    window.clearTimeout(refreshTimer.current)
    // A fresh navigation can commit before the browser's traversal events finish.
    refreshTimer.current = window.setTimeout(() => {
      if (pending.current !== target || address() !== target || (restore && catalogRestores.has(restore))) return
      router.refresh()
    }, 0)
  }, [mask, router])

  const commit = useCallback((next: AccountView | null, id: string) => {
    if (next && id === lastId.current && !document.documentElement.hasAttribute('data-account-pending')) return
    lastId.current = id
    if (next && visited.current.has(id)) {
      confirm()
      return
    }
    if (next) visited.current.add(id)
    // An earlier response may describe the account from before a second tab
    // signed out or switched users. Keep it masked and confirm the latest state.
    if (next && invalidatedWhilePending.current) {
      invalidatedWhilePending.current = false
      pending.current = ''
      confirm()
      return
    }
    lastURL.current = address()
    if (lastURL.current !== recheckingAddress) recheckingAddress = ''
    // A refresh can replace the browser entry without its section fragment.
    if (pending.current === lastURL.current && anchor.current && !location.hash) {
      try {
        window.history.replaceState(window.history.state, '', lastURL.current + anchor.current)
      } catch { /* A blocked history write must not prevent account recovery. */ }
    }
    clear()
    setView(next)
    if (!next) return
    const previous = current.current
    current.current = next
    const changed = previous.status !== next.status ||
      (previous.status === 'signed' && next.status === 'signed' &&
        (previous.email !== next.email || previous.role !== next.role))
    if (changed && !remoteChange.current) {
      try {
        // Other tabs only receive a signal, never identity or session data.
        localStorage.setItem(accountInvalidation, String(Date.now()))
      } catch { /* Storage can be unavailable in private browsing. */ }
    }
    remoteChange.current = false
  }, [clear, confirm])

  useLayoutEffect(() => {
    const hide = (event: PageTransitionEvent) => {
      if (event.persisted) document.documentElement.dataset.accountPending = ''
    }
    const show = (event: PageTransitionEvent) => {
      if (event.persisted) {
        recheckingAddress = address()
        confirm(event)
      }
    }
    const traverse = () => {
      // Let Next handle the traversal first. Only a reused page snapshot
      // needs a refresh, as determined by commit() after the route changes.
      if (address() !== lastURL.current) mask()
    }
    const changed = (event: StorageEvent) => {
      if (event.key !== accountInvalidation) return
      recheckingAddress = address()
      remoteChange.current = true
      if (pending.current === address()) {
        invalidatedWhilePending.current = true
        return
      }
      confirm()
    }
    window.addEventListener('pagehide', hide)
    window.addEventListener('pageshow', show)
    window.addEventListener('popstate', traverse)
    window.addEventListener('storage', changed)
    return () => {
      window.removeEventListener('pagehide', hide)
      window.removeEventListener('pageshow', show)
      window.removeEventListener('popstate', traverse)
      window.removeEventListener('storage', changed)
      clear()
    }
  }, [clear, confirm, mask])

  return (
    <Commit.Provider value={commit}>
      <Account.Provider value={view}>
        {children}
        {retry && <div className="account-recovery" role="alert">
          <p>暂时无法确认登录状态。</p>
          <button type="button" onClick={() => { clear(); confirm() }}>重试</button>
        </div>}
      </Account.Provider>
    </Commit.Provider>
  )
}
