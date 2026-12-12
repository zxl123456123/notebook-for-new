'use client'

import type { ReactNode } from 'react'

export function ResourceLink({ href, source, children }: { href: string; source: string; children: ReactNode }) {
  return (
    <a href={href} onClick={event => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      try {
        window.history.replaceState(window.history.state, '', source)
      } catch {
        // Keep native navigation and the detail page's return link available.
      }
    }}>
      {children}
    </a>
  )
}
