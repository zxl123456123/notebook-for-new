'use client'

import { useRouter } from 'next/navigation'
import { useEffectEvent, useLayoutEffect, useRef, useState, useTransition } from 'react'
import type { ShowcaseDirection } from './research-catalog'
import { markCatalogRestore } from './account-context'

const field = 'notebookResearchCatalog'

type CatalogSelection = { directionId: number | null; query: string }
const empty: CatalogSelection = { directionId: null, query: '' }

function readCatalogEntry(state: unknown): CatalogSelection {
  if (!state || typeof state !== 'object' || !(field in state)) return empty
  const value = state[field]
  if (!value || typeof value !== 'object' || !('v' in value) || !('directionId' in value)) return empty
  const { directionId } = value
  if (directionId !== null && (typeof directionId !== 'number' || !Number.isSafeInteger(directionId) || directionId <= 0)) return empty
  if (value.v === 1) return { directionId, query: '' }
  if (value.v !== 2 || !('query' in value) || typeof value.query !== 'string') return empty
  return { directionId, query: value.query.trim() }
}

function writeCatalogEntry(selection: CatalogSelection) {
  const state = window.history.state
  if (state != null && (typeof state !== 'object' || Array.isArray(state))) return
  const { directionId } = selection
  const query = selection.query.trim()
  const current = state?.[field]
  const next = { ...state }
  if (query) {
    if (current?.v === 2 && current.directionId === directionId && current.query === query) return
    next[field] = { v: 2, directionId, query }
  } else if (directionId !== null) {
    if (current?.v === 1 && current.directionId === directionId) return
    next[field] = { v: 1, directionId }
  } else {
    if (!(field in next)) return
    delete next[field]
  }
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
  const [selection, setSelection] = useState<CatalogSelection>({ directionId: previewId ?? null, query: '' })
  const latest = useRef(selection)
  const visit = useRef<Visit | null>(null)
  const refreshing = useRef<Refresh | null>(null)
  const [pending, startTransition] = useTransition()
  const router = useRouter()

  function update(next: CatalogSelection) {
    latest.current = next
    setSelection(next)
    // The user can traverse or reload before blur or the next React commit.
    if (catalog) writeCatalogEntry(next)
  }

  function select(directionId: number | null) {
    update({ ...latest.current, directionId })
  }

  function setQuery(query: string) {
    update({ ...latest.current, query })
  }

  function validate(next: CatalogSelection) {
    const valid = directions.some(direction => direction.id === next.directionId)
    update(valid ? next : { ...next, directionId: null })
  }

  function rememberSelection() {
    if (catalog) writeCatalogEntry(latest.current)
  }

  const enter = useEffectEvent(() => {
    visit.current = { key: entryKey() }
    validate(readCatalogEntry(window.history.state))
  })

  const revalidate = useEffectEvent(() => {
    const owner = visit.current
    if (!owner || refreshing.current) return
    refreshing.current = { owner, pending: false }
    startTransition(() => router.refresh())
  })

  useLayoutEffect(() => {
    if (!catalog) return
    // A same-document forward traversal can remount us after popstate.
    // Fresh entries have no catalog snapshot.
    enter()

    let timer: number | undefined
    function leave() {
      window.clearTimeout(timer)
      visit.current = null
    }
    function onShow(event: PageTransitionEvent) {
      if (!event.persisted) return
      markCatalogRestore(event)
      enter()
      // A traversal can also dispatch popstate before the next task.
      timer = window.setTimeout(revalidate, 0)
    }
    function onTraverse() {
      if (location.pathname !== '/about') {
        leave()
        return
      }
      enter()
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
    if (!request) {
      // A session refresh also replaces Next's current history entry.
      if (catalog && visit.current && location.pathname === '/about') writeCatalogEntry(latest.current)
      return
    }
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
    validate(latest.current)
  }, [catalog, pending, directions])

  return { selection, select, setQuery, rememberSelection }
}
