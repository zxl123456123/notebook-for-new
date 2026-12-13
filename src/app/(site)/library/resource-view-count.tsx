'use client'

import { useEffect, useSyncExternalStore } from 'react'

// Cached reader pages can contain a count from before the last explicit visit.
const latestCounts = new Map<number, number>()
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

async function recordVisit(id: number) {
  try {
    const response = await fetch(`/api/resource-views/${id}`, { method: 'POST', keepalive: true })
    if (!response.ok) return
    const { viewCount } = await response.json()
    if (!Number.isSafeInteger(viewCount) || viewCount <= (latestCounts.get(id) ?? 0)) return
    latestCounts.set(id, viewCount)
    listeners.forEach(listener => listener())
  } catch {
    // A failed count update must leave the resource readable.
  }
}

export function ResourceViewCount({ id, initialCount, record }: { id: number; initialCount: number; record: boolean }) {
  const count = useSyncExternalStore(subscribe, () => Math.max(initialCount, latestCounts.get(id) ?? 0), () => initialCount)

  useEffect(() => {
    if (!record) return
    // Strict Mode cleans up its first effect before this microtask runs.
    let active = true
    queueMicrotask(() => {
      if (active && !document.documentElement.hasAttribute('data-account-pending')) void recordVisit(id)
    })
    return () => { active = false }
  }, [id, record])

  return (
    <span className="library-view-count">
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
        <circle cx="12" cy="12" r="3" />
      </svg>
      {count} 次浏览
    </span>
  )
}
