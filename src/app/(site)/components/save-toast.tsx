'use client'

import { useEffect, useState } from 'react'

let notify: ((message: string) => void) | null = null

export function showToast(message: string) {
  if (notify) {
    notify(message)
    return
  }
  try { sessionStorage.setItem('site-toast', message) } catch { /* private mode */ }
}

export function ToastHost() {
  const [message, setMessage] = useState<string | null>(null)
  const [leaving, setLeaving] = useState(false)

  useEffect(() => {
    notify = value => {
      setLeaving(false)
      setMessage(value)
    }
    try {
      const stored = sessionStorage.getItem('site-toast')
      if (stored) {
        sessionStorage.removeItem('site-toast')
        setMessage(stored)
      }
    } catch { /* private mode */ }
    return () => { notify = null }
  }, [])

  useEffect(() => {
    if (!message || leaving) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const hide = window.setTimeout(() => setLeaving(true), reduce ? 2200 : 2800)
    return () => window.clearTimeout(hide)
  }, [message, leaving])

  useEffect(() => {
    if (!leaving) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const done = window.setTimeout(() => {
      setMessage(null)
      setLeaving(false)
    }, reduce ? 0 : 180)
    return () => window.clearTimeout(done)
  }, [leaving])

  if (!message) return null
  return (
    <p className="toast" role="status" data-leaving={leaving || undefined}>
      {message}
      <button type="button" onClick={() => setLeaving(true)}>关闭</button>
    </p>
  )
}
