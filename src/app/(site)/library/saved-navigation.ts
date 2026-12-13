// Only the next matching client navigation can consume a save. Suspense may
// delay the reader indefinitely, so invalidate on navigation, not a timer.
let saved: { id: number; target: string; events: AbortController } | undefined

function forget() {
  saved?.events.abort()
  saved = undefined
}

export function markSaved(id: number, href: string) {
  forget()
  const events = new AbortController()
  saved = { id, target: new URL(href, location.href).href, events }
  const options = { capture: true, signal: events.signal }
  window.addEventListener('pagehide', forget, options)
  window.addEventListener('popstate', forget, options)
  document.addEventListener('submit', forget, options)
  document.addEventListener('click', event => {
    if (event.target instanceof Element && event.target.closest('a[href]')) forget()
  }, options)
}

export function consumeSaved(id: number) {
  const match = saved?.id === id && saved.target === location.href
  forget()
  return match
}
