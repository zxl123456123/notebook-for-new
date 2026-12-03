'use client'

import { useLayoutEffect, useRef } from 'react'

function spring(t: number) {
  const c1 = 1.35
  const c3 = c1 + 1
  return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2
}

export function CountUp({ value }: { value: number }) {
  const node = useRef<HTMLSpanElement>(null)
  const from = useRef(0)

  useLayoutEffect(() => {
    const target = node.current
    if (!target) return
    const start = from.current
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce || start === value) {
      target.textContent = String(value)
      from.current = value
      return
    }
    const began = performance.now()
    let frame = 0
    const tick = (now: number) => {
      const t = Math.min(1, (now - began) / 720)
      const next = Math.round(start + (value - start) * spring(t))
      target.textContent = String(next)
      if (t < 1) frame = requestAnimationFrame(tick)
      else {
        target.textContent = String(value)
        from.current = value
      }
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value])

  return <span ref={node}>{value}</span>
}
