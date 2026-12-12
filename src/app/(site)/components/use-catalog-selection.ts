'use client'

import { useRouter } from 'next/navigation'
import { useEffectEvent, useLayoutEffect, useRef, useState, useTransition } from 'react'
import type { ShowcaseDirection } from './research-catalog'

const field = 'notebookResearchCatalog'

function readCatalogEntry(state: unknown): number | null {
  if (!state || typeof state !== 'object' || !(field in state)) return null
  const value = state[field]
  if (!value || typeof value !== 'object' || !('v' in value) || value.v !== 1 || !('directionId' in value)) return null
  const id = value.directionId
  return typeof id === 'number' && Number.isSafeInteger(id) && id > 0 ? id : null
}

function writeCatalogEntry(id: number | null) {
  const state = window.history.state
  if (state != null && (typeof state !== 'object' || Array.isArray(state))) return
  if (id === null ? !(field in (state ?? {})) : readCatalogEntry(state) === id) return
  const next = { ...state }
  if (id === null) delete next[field]
  else next[field] = { v: 1, directionId: id }
  try {
    window.history.replaceState(next, '')
  } catch {
    // Browsers can throttle history writes. Filtering still works in this document.
  }
}

function entryKey() {
  const browser = window as Window & { navigation?: { currentEntry?: { key: string } } }
  return browser.navigation?.currentEntry?.key
}

type Visit = { key: string | undefined }
type Refresh = { owner: Visit; pending: boolean }

export function useCatalogSelection(directions: ShowcaseDirection[], previewId?: number) {
  const catalog = previewId === undefined
  const [selectedId, setSelectedId] = useState(previewId ?? null)
  const latest = useRef(selectedId)
  const visit = useRef<Visit | null>(null)
  const refreshing = useRef<Refresh | null>(null)
  const [pending, startTransition] = useTransition()
  const router = useRouter()

  function select(id: number | null) {
    latest.current = id
    setSelectedId(id)
    if (catalog) writeCatalogEntry(id)
  }

  function rememberSelection() {
    if (catalog) writeCatalogEntry(latest.current)
  }

  const enter = useEffectEvent((restore: boolean) => {
    visit.current = { key: entryKey() }
    const id = restore ? readCatalogEntry(window.history.state) : null
    select(directions.some(direction => direction.id === id) ? id : null)
  })

  const revalidate = useEffectEvent(() => {
    const owner = visit.current
    if (!owner || refreshing.current) return
    refreshing.current = { owner, pending: false }
    startTransition(() => router.refresh())
  })

  useLayoutEffect(() => {
    if (!catalog) return
    const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
    enter(navigation?.type === 'back_forward' || navigation?.type === 'reload')

    let timer: number | undefined
    function leave() {
      window.clearTimeout(timer)
      visit.current = null
    }
    function onShow(event: PageTransitionEvent) {
      if (!event.persisted) return
      enter(true)
      // A traversal can also dispatch popstate before the next task.
      timer = window.setTimeout(revalidate, 0)
    }
    function onTraverse() {
      if (location.pathname !== '/about') {
        leave()
        return
      }
      enter(true)
    }

    window.addEventListener('pagehide', leave)
    window.addEventListener('pageshow', onShow)
    window.addEventListener('popstate', onTraverse)
    return () => {
      leave()
      window.removeEventListener('pagehide', leave)
      window.removeEventListener('pageshow', onShow)
      window.removeEventListener('popstate', onTraverse)
    }
  }, [catalog])

  useLayoutEffect(() => {
    const request = refreshing.current
    if (!request) return
    if (pending) {
      request.pending = true
      return
    }
    if (!request.pending) return
    refreshing.current = null
    const current = visit.current
    if (!current || current.key !== entryKey() || location.pathname !== '/about') return
    if (request.owner !== current) {
      // A different traversal now owns this component. Fetch for that visit first.
      revalidate()
      return
    }

    // Next's HistoryUpdater replaces custom state on refresh. Read the user's
    // latest choice only after the server's public directions have committed.
    const id = latest.current
    select(directions.some(direction => direction.id === id) ? id : null)
  }, [pending, directions])

  return { selectedId, select, rememberSelection }
}
