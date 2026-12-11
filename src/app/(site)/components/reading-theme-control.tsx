'use client'

import { useLayoutEffect, useState, type FormEvent } from 'react'
import { isReadingTheme, readingCookie, readingMaxAge, type ReadingTheme } from './reading-preference'

let sessionPreference: ReadingTheme | undefined

function readPreference() {
  try {
    const key = readingCookie + '='
    const value = document.cookie.split('; ').find(pair => pair.startsWith(key))?.slice(key.length)
    return isReadingTheme(value) ? value : undefined
  } catch {
    return undefined
  }
}

export function ThemeSwitch({ initial }: { initial: ReadingTheme }) {
  const [theme, setTheme] = useState(initial)
  const nextTheme = theme === 'dark' ? 'light' : 'dark'

  useLayoutEffect(() => {
    // A prefetched layout or a browser-restored page may carry an older cookie value.
    const sync = () => {
      const current = sessionPreference ?? readPreference() ?? 'dark'
      document.documentElement.dataset.readingTheme = current
      setTheme(current)
    }
    sync()
    window.addEventListener('pageshow', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      window.removeEventListener('pageshow', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [initial])

  function toggle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    sessionPreference = nextTheme
    try {
      document.cookie = `${readingCookie}=${nextTheme}; Path=/; Max-Age=${readingMaxAge}; SameSite=Lax`
      if (readPreference() === nextTheme) sessionPreference = undefined
    } catch {
      // Keep the chosen appearance in this JS session when cookies are blocked.
    }
    document.documentElement.dataset.readingTheme = nextTheme
    setTheme(nextTheme)
  }

  return (
    <form className="site-theme" method="post" action="/appearance" onSubmit={toggle}>
      <input type="hidden" name="theme" value={nextTheme} />
      <button data-theme-switch="" type="submit" aria-label="浅色主题" aria-pressed={theme === 'light'} title={nextTheme === 'light' ? '切换到浅色主题' : '切换到深色主题'}>
        <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
          <circle cx="12" cy="12" r="4" /><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2" />
        </svg>
        <span>浅色</span>
      </button>
    </form>
  )
}
