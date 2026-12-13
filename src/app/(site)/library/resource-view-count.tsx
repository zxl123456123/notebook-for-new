'use client'

import { useEffect, useSyncExternalStore } from 'react'
import { isAccountRecheck } from '../components/account-context'
import { consumeSaved } from './saved-navigation'

// Cached reader pages can contain a count from before the last explicit visit.
const latestCounts = new Map<number, number>()
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

function publishCount(id: number, value: number) {
  if (!Number.isSafeInteger(value) || value <= (latestCounts.get(id) ?? 0)) return
  latestCounts.set(id, value)
  listeners.forEach(listener => listener())
}

async function recordVisit(id: number, readerID?: number) {
  const headers = new Headers()
  if (readerID) headers.set('X-Notebook-Reader', String(readerID))
  if (consumeSaved(id)) headers.set('X-Notebook-Auto-Open', '1')
  try {
    const response = await fetch(`/api/resource-views/${id}`, { method: 'POST', headers, keepalive: true })
    if (!response.ok) return
    const { viewCount } = await response.json()
    publishCount(id, viewCount)
  } catch {
    // A failed count update must leave the resource readable.
  }
}

type CountProps = { id: number; initialCount: number } & (
  | { compact: true; record?: never; readerID?: never }
  | { compact?: false; record: boolean; readerID?: number }
)

export function ResourceViewCount({ id, initialCount, compact, record, readerID }: CountProps) {
  const count = useSyncExternalStore(subscribe, () => Math.max(initialCount, latestCounts.get(id) ?? 0), () => initialCount)

  useEffect(() => { publishCount(id, initialCount) }, [id, initialCount])

  useEffect(() => {
    if (!record) return
    // Strict Mode cleans up its first effect before this microtask runs.
    let active = true
    queueMicrotask(() => {
      if (active && !isAccountRecheck()) void recordVisit(id, readerID)
    })
    return () => { active = false }
  }, [id, record, readerID])

  return (
    <span className="library-view-count" id={compact ? `library-views-${id}` : undefined}
      role={compact ? 'img' : undefined} aria-label={compact ? `${count} 次浏览` : undefined}>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
        <circle cx="12" cy="12" r="3" />
      </svg>
      {count}{!compact && ' 次浏览'}
    </span>
  )
}
