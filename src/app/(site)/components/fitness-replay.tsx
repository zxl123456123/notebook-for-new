'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { fitnessReplay } from './fitness-model'
import type { createFitnessScene } from './fitness-scene'
import './fitness-replay.css'

const startYaw = -26 * Math.PI / 180
const startElevation = 32 * Math.PI / 180

function FitnessContours({ generation }: { generation: number }) {
  const population = fitnessReplay[generation]
  const px = (x: number) => (x + 5) * 10
  const py = (y: number) => (5 - y) * 10
  const best = population[0]
  return (
    <svg className="fitness-contours" role="img" aria-label={`第 ${generation} 代种群的适应度等高线俯视图`} viewBox="-7 -3 114 110">
      <image href="/research/fitness-contours.webp" width="100" height="100" />
      <path d="M0 0v100h100" fill="none" stroke="#9ba98f" strokeWidth=".45" />
      <g fill="#ad542d" stroke="#fffaf0" strokeWidth=".45">
        {population.slice(1).map((candidate, i) => <circle key={i} cx={px(candidate.x)} cy={py(candidate.y)} r="1.5" />)}
      </g>
      <path transform={`translate(${px(best.x)} ${py(best.y)})`} d="M0 -2.7 2.3 0 0 2.7 -2.3 0Z" fill="#285e82" stroke="#fffaf0" strokeWidth=".55" />
      <g fill="var(--ink)" fontSize="5.25"><text x="101.5" y="101">x</text><text x="-4.7" y="1.5">y</text></g>
    </svg>
  )
}

export function FitnessReplay() {
  const [generation, setGeneration] = useState(0)
  const [interactive, setInteractive] = useState(false)
  const [webgl, setWebgl] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const sceneState = useRef({ generation: 0, yaw: startYaw, elevation: startElevation })
  const invalidate = useRef<() => void>(() => {})
  const pointer = useRef<{ id: number; x: number; y: number } | null>(null)
  const sliderId = useId()
  const last = fitnessReplay.length - 1
  const score = fitnessReplay[generation][0].fitness.toFixed(3)

  useEffect(() => {
    sceneState.current.generation = generation
    invalidate.current()
  }, [generation])

  useEffect(() => {
    setInteractive(true)
    const canvas = canvasRef.current
    if (!canvas) return
    let active = true, visible = false, attempted = false, frame = 0
    let scene: ReturnType<typeof createFitnessScene> | undefined
    const stopFrame = () => { cancelAnimationFrame(frame); frame = 0 }
    function fallback() {
      stopFrame()
      scene?.dispose()
      scene = undefined
      if (active) setWebgl(false)
    }
    function draw() {
      frame = 0
      if (!scene || !visible || document.hidden) return
      const { generation, yaw, elevation } = sceneState.current
      try {
        scene.draw(generation, yaw, elevation)
        setWebgl(true)
      } catch {
        fallback()
      }
    }
    async function update() {
      if (!visible || document.hidden) { stopFrame(); return }
      if (!attempted) {
        attempted = true
        try {
          const { createFitnessScene } = await import('./fitness-scene')
          if (!active) return
          if (!visible || document.hidden) { attempted = false; return }
          scene = createFitnessScene(canvas!)
        } catch {
          fallback()
          return
        }
      }
      if (scene && !frame) frame = requestAnimationFrame(draw)
    }
    const visibility = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      void update()
    })
    visibility.observe(canvas)
    const bounds = new ResizeObserver(() => { void update() })
    bounds.observe(canvas)
    canvas.addEventListener('webglcontextlost', fallback)
    document.addEventListener('visibilitychange', update)
    invalidate.current = update
    return () => {
      active = false
      invalidate.current = () => {}
      visibility.disconnect()
      bounds.disconnect()
      document.removeEventListener('visibilitychange', update)
      canvas.removeEventListener('webglcontextlost', fallback)
      fallback()
    }
  }, [])

  function rotate(horizontal: number, vertical: number) {
    const view = sceneState.current
    view.yaw += horizontal
    view.elevation = Math.max(14 * Math.PI / 180, Math.min(74 * Math.PI / 180, view.elevation + vertical))
    invalidate.current()
  }

  return (
    <figure className="fitness-replay" data-fitness-lab="" data-backend={webgl ? 'webgl' : 'contour'} data-generation={generation}>
      <figcaption className="fitness-heading">
        <div><p>进化计算 · Himmelblau 地形</p><h2>种群怎样找到高峰？</h2></div>
        <span>{webgl ? '拖动旋转' : '等高线俯视图'}</span>
      </figcaption>
      <div className="fitness-plot">
        {!webgl && <FitnessContours generation={generation} />}
        <canvas ref={canvasRef} tabIndex={webgl ? 0 : -1} role="img" aria-hidden={!webgl}
          aria-label="三维适应度地形。用方向键旋转，Home 键复位。"
          onKeyDown={event => {
            if (event.key === 'Home') {
              sceneState.current.yaw = startYaw
              sceneState.current.elevation = startElevation
              invalidate.current()
            } else if (event.key === 'ArrowLeft') rotate(-0.12, 0)
            else if (event.key === 'ArrowRight') rotate(0.12, 0)
            else if (event.key === 'ArrowUp') rotate(0, 0.09)
            else if (event.key === 'ArrowDown') rotate(0, -0.09)
            else return
            event.preventDefault()
          }}
          onPointerDown={event => {
            if (!event.isPrimary || event.button !== 0) return
            pointer.current = { id: event.pointerId, x: event.clientX, y: event.clientY }
            event.currentTarget.setPointerCapture(event.pointerId)
          }}
          onPointerMove={event => {
            const p = pointer.current
            if (!p || p.id !== event.pointerId) return
            rotate((event.clientX - p.x) * 0.007, event.pointerType === 'touch' ? 0 : (event.clientY - p.y) * 0.005)
            p.x = event.clientX
            p.y = event.clientY
          }}
          onLostPointerCapture={() => { pointer.current = null }}
          onPointerCancel={() => { pointer.current = null }}
        />
      </div>
      <div className="fitness-legend">
        <span><i aria-hidden="true" />种群个体</span><span><i className="fitness-winner" aria-hidden="true" />当代最佳</span>
        <span>峰越高，解越好</span>
      </div>
      <div className="fitness-controls">
        <div className="fitness-generation">
          <label htmlFor={sliderId}>演化代数</label>
          <output htmlFor={sliderId}>{generation} / {last}</output>
          <input id={sliderId} type="range" min={0} max={last} step={1} value={generation} disabled={!interactive}
            aria-valuetext={`第 ${generation} 代，最佳适应度 ${score}`}
            onChange={event => setGeneration(event.currentTarget.valueAsNumber)} />
        </div>
        <div className="fitness-score"><span>最佳适应度</span><strong>{score}</strong></div>
      </div>
    </figure>
  )
}
