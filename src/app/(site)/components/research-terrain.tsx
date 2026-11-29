'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { createTerrainRenderer } from './terrain-drawing'
import './research-terrain.css'

export function ResearchTerrain() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const hintId = useId()
  const settings = useRef({ flat: false, playing: false, angle: -0.28 })
  const redraw = useRef<() => void>(() => {})
  const [flat, setFlat] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let ctx: CanvasRenderingContext2D | null = null
    try {
      ctx = canvas.getContext('2d')
    } catch {
      setFailed(true)
      return
    }
    if (!ctx) {
      setFailed(true)
      return
    }
    const context = ctx
    let draw: ReturnType<typeof createTerrainRenderer> | undefined
    let meshSteps = 0
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const state = settings.current
    let width = 0, height = 0, phase = 0, blend = Number(state.flat)
    let visible = false, frame = 0, previous = 0, dirty = true, lost = false
    let pointer: { id: number; x: number } | null = null
    const stop = () => {
      cancelAnimationFrame(frame)
      frame = 0
      previous = 0
    }
    const schedule = () => {
      if (visible && !document.hidden && !lost && !frame && width && height) frame = requestAnimationFrame(render)
    }
    const invalidate = () => {
      dirty = true
      schedule()
    }
    function render(now: number) {
      frame = 0
      const elapsed = previous ? now - previous : 0
      const target = Number(state.flat)
      if (dirty || !previous || target !== blend || elapsed >= 1000 / 30 - 1) {
        const steps = width < 450 ? 26 : 34
        if (!draw || steps !== meshSteps) {
          meshSteps = steps
          draw = createTerrainRenderer(context, steps)
        }
        const dt = Math.min(elapsed / 1000, 0.08)
        if (motion.matches || Math.abs(target - blend) < 0.002) blend = target
        else blend += (target - blend) * (1 - Math.exp(-dt * 9))
        if (state.playing && !pointer) {
          state.angle += dt * 0.032
          phase += dt * 0.45
        }
        draw(width, height, state.angle, blend, phase)
        dirty = false
        previous = now
      }
      if ((state.playing && !pointer) || target !== blend) schedule()
      else previous = 0
    }
    const resize = () => {
      const bounds = canvas.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const pixelWidth = Math.round(bounds.width * dpr)
      const pixelHeight = Math.round(bounds.height * dpr)
      if (width === bounds.width && height === bounds.height && canvas.width === pixelWidth && canvas.height === pixelHeight) return
      width = bounds.width
      height = bounds.height
      canvas.width = pixelWidth
      canvas.height = pixelHeight
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      invalidate()
    }
    function motionChange() {
      state.playing = !motion.matches
      setPlaying(state.playing)
      invalidate()
    }
    function visibilityChange() {
      if (visible && !document.hidden) invalidate()
      else stop()
    }
    const down = (e: PointerEvent) => {
      if (!e.isPrimary || e.button !== 0) return
      pointer = { id: e.pointerId, x: e.clientX }
      canvas.setPointerCapture(e.pointerId)
    }
    function move(e: PointerEvent) {
      if (!pointer || pointer.id !== e.pointerId) return
      state.angle += (e.clientX - pointer.x) * 0.008
      pointer.x = e.clientX
      invalidate()
    }
    function up(e: PointerEvent) {
      if (pointer?.id !== e.pointerId) return
      pointer = null
      invalidate()
    }
    const contextLost = (event: Event) => {
      event.preventDefault()
      lost = true
      stop()
      setFailed(true)
    }
    const contextRestored = () => {
      lost = false
      setFailed(false)
      width = 0
      resize()
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      visibilityChange()
    })
    const sizeObserver = new ResizeObserver(resize)
    sizeObserver.observe(canvas)
    observer.observe(canvas)
    redraw.current = invalidate
    motionChange()
    window.addEventListener('resize', resize)
    motion.addEventListener('change', motionChange)
    document.addEventListener('visibilitychange', visibilityChange)
    canvas.addEventListener('pointerdown', down)
    canvas.addEventListener('pointermove', move)
    canvas.addEventListener('lostpointercapture', up)
    canvas.addEventListener('contextlost', contextLost)
    canvas.addEventListener('contextrestored', contextRestored)
    return () => {
      stop()
      observer.disconnect()
      sizeObserver.disconnect()
      redraw.current = () => {}
      window.removeEventListener('resize', resize)
      motion.removeEventListener('change', motionChange)
      document.removeEventListener('visibilitychange', visibilityChange)
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('lostpointercapture', up)
      canvas.removeEventListener('contextlost', contextLost)
      canvas.removeEventListener('contextrestored', contextRestored)
    }
  }, [])

  function switchView(next: boolean) {
    settings.current.flat = next
    setFlat(next)
    redraw.current()
  }
  function togglePlayback() {
    settings.current.playing = !settings.current.playing
    setPlaying(settings.current.playing)
    redraw.current()
  }

  return (
    <figure className="research-terrain">
      <figcaption className="terrain-caption">
        <span className="terrain-title">优化地形示意</span>
        <span className="terrain-key"><i aria-hidden="true" />候选解</span>
      </figcaption>
      <div className="terrain-plot">
        <canvas ref={canvasRef} tabIndex={failed ? -1 : 0} role="img" aria-label="多峰目标函数地形与候选解轨迹" aria-describedby={hintId}
          onKeyDown={(e) => {
            if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
            e.preventDefault()
            settings.current.angle += e.key === 'ArrowLeft' ? -0.12 : 0.12
            redraw.current()
          }}
        >多峰曲面表示目标函数，橙色轨迹标出候选解在曲面上的位置。</canvas>
        {failed && <p className="terrain-fallback" role="status">当前设备无法绘制地形。多峰曲面表示目标函数，橙色轨迹标出候选解的位置。</p>}
      </div>
      <div className="terrain-controls">
        <div className="terrain-modes" role="group" aria-label="地形视图">
          <button type="button" disabled={failed} aria-pressed={!flat} onClick={() => switchView(false)}>曲面</button>
          <button type="button" disabled={failed} aria-pressed={flat} onClick={() => switchView(true)}>等高线</button>
        </div>
        <button className="terrain-playback" type="button" disabled={failed} aria-label="自动播放" aria-pressed={playing}
          title={playing ? '暂停动画' : '播放动画'} onClick={togglePlayback}>
          <span className={playing ? 'terrain-pause-icon' : 'terrain-play-icon'} aria-hidden="true" />
        </button>
        <span className="terrain-hint" id={hintId}>横向拖动或按 ← → 旋转</span>
      </div>
    </figure>
  )
}
