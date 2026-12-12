'use client'

import { useEffect, useRef, type RefObject } from 'react'

type Point = { x: number; y: number }
type Actions = {
  exploring: boolean
  explore: (active: boolean) => void
  hold: (active: boolean) => void
  rotate: (dx: number, dy: number) => void
  pan: (dx: number, dy: number) => void
  zoom: (factor: number, point: Point) => void
  pick: (point: Point, radius: number) => void
  reset: () => void
  escape: () => void
}

export function useFitnessGestures(ref: RefObject<HTMLDivElement | null>, actions: Actions) {
  const latest = useRef(actions)
  useEffect(() => {
    latest.current = actions
  })
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const surface = el
    const pointers = new Map<number, Point>()
    let start: Point | null = null,
      moved = false,
      browse = false
    const events = new AbortController()
    const opts = { signal: events.signal }
    function local(event: MouseEvent): Point {
      const box = surface.getBoundingClientRect()
      return { x: event.clientX - box.left, y: event.clientY - box.top }
    }
    function pair(points: Point[]) {
      const [a, b] = points
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) }
    }
    function clear() {
      const ids = [...pointers.keys()]
      pointers.clear()
      start = null
      for (const id of ids) if (surface.hasPointerCapture(id)) surface.releasePointerCapture(id)
      latest.current.hold(false)
    }
    surface.addEventListener(
      'pointerdown',
      (event) => {
        if (event.button !== 0 || pointers.has(event.pointerId)) return
        const point = local(event)
        if (!pointers.size) {
          browse = event.pointerType === 'touch' && !latest.current.exploring
          moved = false
          start = point
        } else moved = true
        pointers.set(event.pointerId, point)
        surface.setPointerCapture(event.pointerId)
        if (!browse) {
          surface.focus({ preventScroll: true })
          latest.current.hold(true)
        }
      },
      opts,
    )
    surface.addEventListener(
      'pointermove',
      (event) => {
        const previous = pointers.get(event.pointerId)
        if (!previous) return
        const point = local(event)
        const before = [...pointers.values()]
        pointers.set(event.pointerId, point)
        if (!moved && start) moved = Math.hypot(point.x - start.x, point.y - start.y) > 4
        if (!moved || browse) return
        if (pointers.size === 2) {
          const a = pair(before),
            b = pair([...pointers.values()])
          if (a.distance > 1 && b.distance > 1) latest.current.zoom(b.distance / a.distance, a)
          latest.current.pan(b.x - a.x, b.y - a.y)
        } else if (pointers.size === 1) {
          const move = event.shiftKey ? latest.current.pan : latest.current.rotate
          move(point.x - previous.x, point.y - previous.y)
        }
      },
      opts,
    )
    surface.addEventListener(
      'pointerup',
      (event) => {
        if (!pointers.delete(event.pointerId)) return
        if (surface.hasPointerCapture(event.pointerId)) surface.releasePointerCapture(event.pointerId)
        if (pointers.size) return
        latest.current.hold(false)
        if (!moved && start && Math.hypot(local(event).x - start.x, local(event).y - start.y) <= 4) {
          if (browse) {
            latest.current.explore(true)
            surface.focus({ preventScroll: true })
          } else latest.current.pick(local(event), event.pointerType === 'touch' ? 22 : 11)
        }
        start = null
      },
      opts,
    )
    surface.addEventListener('pointercancel', clear, opts)
    surface.addEventListener(
      'lostpointercapture',
      (e) => {
        if (pointers.has(e.pointerId)) clear()
      },
      opts,
    )
    const leave = () => {
      clear()
      latest.current.explore(false)
    }
    surface.addEventListener('blur', leave, opts)
    window.addEventListener('blur', leave, opts)
    surface.addEventListener(
      'wheel',
      (event) => {
        if (document.activeElement !== surface || event.ctrlKey || event.metaKey) return
        event.preventDefault()
        const units = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? surface.clientHeight : 1
        latest.current.zoom(
          Math.exp(-Math.max(-160, Math.min(160, event.deltaY * units)) * 0.0025),
          local(event),
        )
      },
      { ...opts, passive: false },
    )
    surface.addEventListener(
      'keydown',
      (event) => {
        if (event.ctrlKey || event.metaKey || event.altKey) return
        const a = latest.current
        const center = { x: surface.clientWidth / 2, y: surface.clientHeight / 2 }
        const arrow = { ArrowLeft: [-15, 0], ArrowRight: [15, 0], ArrowUp: [0, 15], ArrowDown: [0, -15] }[
          event.key
        ]
        if (arrow) (event.shiftKey ? a.pan : a.rotate)(arrow[0], arrow[1])
        else if (event.key === '+' || event.key === '=') a.zoom(1.25, center)
        else if (event.key === '-') a.zoom(0.8, center)
        else if (event.key === 'Home') a.reset()
        else if (event.key === 'Escape') {
          event.stopPropagation()
          clear()
          a.escape()
          a.explore(false)
        } else return
        event.preventDefault()
      },
      opts,
    )
    return () => {
      events.abort()
      clear()
    }
  }, [ref])
}
