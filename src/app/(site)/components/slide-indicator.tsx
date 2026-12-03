'use client'

import { useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode, type RefObject } from 'react'

export type SlideBox = { x: number; y: number; w: number; h: number }

function measure(root: HTMLElement, selector: string): SlideBox | null {
  const current = root.querySelector<HTMLElement>(selector)
  if (!current) return null
  return { x: current.offsetLeft, y: current.offsetTop, w: current.offsetWidth, h: current.offsetHeight }
}

function same(a: SlideBox | null, b: SlideBox | null) {
  return !!a && !!b && a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h
}

function readBox(raw: string | null): SlideBox | null {
  if (!raw) return null
  try {
    const box = JSON.parse(raw) as SlideBox
    if ([box.x, box.y, box.w, box.h].every(value => typeof value === 'number' && Number.isFinite(value) && value >= 0)) return box
  } catch {
    // Ignore a stale or partial session value.
  }
  return null
}

export function useSlideIndicator<T extends HTMLElement>(
  ref: RefObject<T | null>,
  selector: string,
  marker: string,
  storageKey?: string,
) {
  const [box, setBox] = useState<SlideBox | null>(null)
  const [animate, setAnimate] = useState(false)
  const last = useRef<SlideBox | null>(null)
  const frame = useRef(0)

  useLayoutEffect(() => {
    const root = ref.current
    if (!root) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let destination: SlideBox | null = null

    const commit = (value: SlideBox | null, motion: boolean) => {
      last.current = value
      setBox(value)
      setAnimate(motion)
    }

    const remember = (value: SlideBox) => {
      if (!storageKey) return
      try { sessionStorage.setItem(storageKey, JSON.stringify(value)) } catch { /* private mode */ }
    }

    const armedPrevious = (): SlideBox | null => {
      if (!storageKey || reduce) return null
      try {
        const stamp = Number(sessionStorage.getItem(storageKey + ':arm') || 0)
        sessionStorage.removeItem(storageKey + ':arm')
        if (!Number.isFinite(stamp) || Date.now() - stamp > 1600) return null
        return readBox(sessionStorage.getItem(storageKey))
      } catch {
        return null
      }
    }

    const next = measure(root, selector)
    if (next) {
      const previous = last.current ?? armedPrevious()
      remember(next)
      const transitioning = document.documentElement.dataset.vt
      if (previous && !same(previous, next) && !reduce && !transitioning) {
        destination = next
        commit(previous, false)
        frame.current = requestAnimationFrame(() => {
          destination = null
          commit(next, true)
        })
      } else {
        commit(next, false)
      }
    } else {
      commit(null, false)
    }

    const observer = new ResizeObserver(() => {
      const measured = measure(root, selector)
      if (!measured || same(measured, destination) || same(measured, last.current)) return
      cancelAnimationFrame(frame.current)
      destination = null
      remember(measured)
      commit(measured, false)
    })
    observer.observe(root)
    return () => {
      cancelAnimationFrame(frame.current)
      observer.disconnect()
    }
  }, [marker, ref, selector, storageKey])

  function arm(event: MouseEvent) {
    if (!storageKey || event.button !== 0) return
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    const link = (event.target as Element | null)?.closest?.('a')
    if (!link || !ref.current?.contains(link)) return
    try { sessionStorage.setItem(storageKey + ':arm', String(Date.now())) } catch { /* private mode */ }
  }

  return { box, animate, arm }
}

export function SlideNav({ className, label, selector, marker, storageKey, children }: {
  className: string
  label: string
  selector: string
  marker: string
  storageKey?: string
  children: ReactNode
}) {
  const ref = useRef<HTMLElement>(null)
  const slide = useSlideIndicator(ref, selector, marker, storageKey)
  return (
    <nav ref={ref} className={slide.box ? className + ' has-slide' : className} aria-label={label} onClick={slide.arm}>
      {slide.box && (
        <span className="slide-indicator" data-animate={slide.animate ? '' : undefined} aria-hidden="true" style={{
          width: slide.box.w, height: slide.box.h, transform: `translate3d(${slide.box.x}px, ${slide.box.y}px, 0)`,
        }} />
      )}
      {children}
    </nav>
  )
}
