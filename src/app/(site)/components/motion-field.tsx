'use client'

import { usePathname, useRouter } from 'next/navigation'
import { useEffect } from 'react'

const glowSelector = '.archive-album-cover, .atlas-city-card, .guide-list a, .library-list a, a.paper-row, .city-button'
const tiltSelector = '.archive-album-cover, .atlas-city-card'
const magnetSelector = 'a.button, button[type="submit"]:not(.atlas-card-close), a.library-cta'
const inkSelector = 'button, a.button, .archive-album-cover, .guide-list a, .city-button, a.library-cta'
const revealSelector = '.guide-list li, .library-list li, .archive-year, .home-shortcuts a, .paper-group, .atlas-details li'

function reduced() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function clamp(value: number, limit: number) {
  return Math.max(-limit, Math.min(limit, value))
}

export function MotionField() {
  const pathname = usePathname()
  const router = useRouter()

  useEffect(() => {
    if (reduced()) return
    let frame = 0
    let glow: HTMLElement | null = null
    let magnet: HTMLElement | null = null

    const paint = (event: PointerEvent) => {
      const target = event.target instanceof Element ? event.target : null
      const nextGlow = target?.closest(glowSelector) as HTMLElement | null
      if (glow && glow !== nextGlow) {
        glow.classList.remove('is-glow')
        glow.style.removeProperty('--tilt-x')
        glow.style.removeProperty('--tilt-y')
      }
      glow = nextGlow ?? null
      if (glow) {
        const bounds = glow.getBoundingClientRect()
        const x = bounds.width ? (event.clientX - bounds.left) / bounds.width : 0.5
        const y = bounds.height ? (event.clientY - bounds.top) / bounds.height : 0.5
        glow.style.setProperty('--spot-x', (x * 100).toFixed(1) + '%')
        glow.style.setProperty('--spot-y', (y * 100).toFixed(1) + '%')
        glow.classList.add('is-glow')
        if (glow.matches(tiltSelector)) {
          glow.style.setProperty('--tilt-y', ((x - 0.5) * 8).toFixed(2) + 'deg')
          glow.style.setProperty('--tilt-x', ((0.5 - y) * 7).toFixed(2) + 'deg')
        }
      }

      const nextMagnet = target?.closest(magnetSelector) as HTMLElement | null
      if (magnet && magnet !== nextMagnet) {
        magnet.style.setProperty('--magnet-x', '0px')
        magnet.style.setProperty('--magnet-y', '0px')
      }
      magnet = nextMagnet ?? null
      if (!magnet) return
      const box = magnet.getBoundingClientRect()
      const dx = event.clientX - (box.left + box.width / 2)
      const dy = event.clientY - (box.top + box.height / 2)
      magnet.style.setProperty('--magnet-x', clamp(dx * 0.35, 8) + 'px')
      magnet.style.setProperty('--magnet-y', clamp(dy * 0.35, 6) + 'px')
    }

    const onMove = (event: PointerEvent) => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => paint(event))
    }

    const onInk = (event: PointerEvent) => {
      if (event.button !== 0) return
      const host = event.target instanceof Element ? event.target.closest(inkSelector) : null
      if (!(host instanceof HTMLElement) || host.hasAttribute('disabled') || host.getAttribute('aria-disabled') === 'true') return
      const spot = document.createElement('span')
      spot.className = 'ink'
      spot.style.left = event.clientX + 'px'
      spot.style.top = event.clientY + 'px'
      document.body.append(spot)
      spot.addEventListener('animationend', () => spot.remove(), { once: true })
    }

    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('pointerdown', onInk)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerdown', onInk)
      glow?.classList.remove('is-glow')
    }
  }, [])

  useEffect(() => {
    if (reduced()) return
    const nodes = [...document.querySelectorAll<HTMLElement>(revealSelector)]
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        entry.target.classList.add('is-in')
        observer.unobserve(entry.target)
      }
    }, { threshold: 0.18, rootMargin: '0px 0px -6% 0px' })
    for (const node of nodes) {
      const bounds = node.getBoundingClientRect()
      if (bounds.top < window.innerHeight * 0.94 && bounds.bottom > 0) node.classList.add('is-in')
      else {
        node.classList.add('reveal')
        observer.observe(node)
      }
    }
    return () => observer.disconnect()
  }, [pathname])

  useEffect(() => {
    if (reduced() || typeof document.startViewTransition !== 'function') return
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null
      if (!(link instanceof HTMLAnchorElement) || link.target || link.hasAttribute('download')) return
      const url = new URL(link.href, location.href)
      if (url.origin !== location.origin) return
      if (url.pathname.startsWith('/admin') || url.pathname.startsWith('/api')) return
      if (url.pathname === location.pathname && url.search === location.search) return
      const root = document.getElementById('main')
      const kind = url.pathname === location.pathname ? 'tab' : 'route'
      event.preventDefault()
      event.stopPropagation()
      document.documentElement.dataset.vt = kind
      const transition = document.startViewTransition(() => new Promise<void>(resolve => {
        let settled = false
        const finish = () => {
          if (settled) return
          settled = true
          observer.disconnect()
          resolve()
        }
        const observer = new MutationObserver(finish)
        if (root) observer.observe(root, { childList: true, subtree: true })
        router.push(url.pathname + url.search + url.hash)
        window.setTimeout(finish, 1400)
      }))
      transition.finished.finally(() => {
        delete document.documentElement.dataset.vt
      })
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [router])

  return null
}
