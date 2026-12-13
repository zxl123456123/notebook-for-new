'use client'

import { useLayoutEffect, useState, type ReactNode } from 'react'
import { accountInvalidation } from '../components/account-context'

export function ActivityContent({ verifyAccount, children }: { verifyAccount: () => Promise<boolean>; children: ReactNode }) {
  const [verified, setVerified] = useState(false)
  useLayoutEffect(() => {
    const root = document.documentElement
    const events = new AbortController()
    const { signal } = events
    let navigating = false
    // A late render (including a server action response) cannot remove this
    // document-level mask. Only a new document may display fresh activity.
    function lock() {
      root.dataset.activityLocked = ''
    }
    function refresh() {
      lock()
      if (document.hidden || navigating) return
      navigating = true
      location.reload()
    }
    document.addEventListener('visibilitychange', () => document.hidden ? lock() : refresh(), { signal })
    window.addEventListener('pagehide', lock, { signal })
    window.addEventListener('pageshow', event => { if (event.persisted) refresh() }, { signal })
    window.addEventListener('storage', event => {
      if (event.key === accountInvalidation) refresh()
    }, { signal })
    if (document.hidden) lock()
    else if (root.hasAttribute('data-activity-locked')) refresh()
    else {
      // The account may already have changed while this document was loading.
      void verifyAccount()
        .then(matches => {
          if (signal.aborted || document.hidden || root.hasAttribute('data-activity-locked')) return
          if (matches) setVerified(true)
          else location.replace('/login')
        })
        .catch(() => { /* Keep the recovery link visible. */ })
    }
    return () => events.abort()
  }, [verifyAccount])

  return (
    <>
      <div className="activity-content" hidden={!verified}>{children}</div>
      <p className="activity-recovery" hidden={verified}>正在确认账号。若长时间没有响应，请<a href="/login">返回成员账号</a>。</p>
    </>
  )
}
