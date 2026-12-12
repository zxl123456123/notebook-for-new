'use client'

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import {
  fitnessReplay,
  focusPose,
  homePose,
  parentOf,
  type CameraPose,
  type Candidate,
} from './fitness-model'
import type { createFitnessScene } from './fitness-scene'
import { useFitnessClock } from './fitness-clock'
import { clamp, contourProjection, FitnessContours, type LinkMode, type Size } from './fitness-contours'
import { useFitnessGestures } from './fitness-gestures'
import './fitness-replay.css'

type Scene = ReturnType<typeof createFitnessScene>
type Label = { x: number; y: number; name: string }
const last = fitnessReplay.length - 1
const chartX = (g: number) => 5 + (210 * g) / last
const chartY = (score: number) =>
  47 - ((score - fitnessReplay[0][0].fitness) * 39) / (100 - fitnessReplay[0][0].fitness)
const trace = fitnessReplay.reduce(
  (path, group, i) =>
    i ? path + ' H' + chartX(i) + ' V' + chartY(group[0].fitness) : 'M5 ' + chartY(group[0].fitness),
  '',
)

function useTerrain(
  stage: React.RefObject<HTMLDivElement | null>,
  canvas: React.RefObject<HTMLCanvasElement | null>,
) {
  const [visible, setVisible] = useState(false)
  const [size, setSize] = useState<Size>({ width: 500, height: 270 })
  const [scene, setScene] = useState<Scene | null>(null)
  const failed = useRef(() => {})
  useEffect(() => {
    const surface = stage.current,
      layer = canvas.current
    if (!surface || !layer) return
    let active = true,
      inView = false,
      attempted = false,
      instance: Scene | undefined
    function fail() {
      const old = instance
      instance = undefined
      old?.dispose()
      if (active) setScene(null)
    }
    failed.current = fail
    function measure() {
      const width = surface!.clientWidth,
        height = surface!.clientHeight
      if (width && height)
        setSize((old) => (old.width === width && old.height === height ? old : { width, height }))
    }
    async function update() {
      const shown = inView && !document.hidden
      setVisible(shown)
      if (!shown || attempted) return
      attempted = true
      try {
        const { createFitnessScene } = await import('./fitness-scene')
        if (!active) return
        if (!inView || document.hidden) {
          attempted = false
          return
        }
        instance = createFitnessScene(layer!)
        setScene(instance)
      } catch {
        fail()
      }
    }
    const bounds = new ResizeObserver(measure)
    bounds.observe(surface)
    const visibility = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting
      void update()
    })
    visibility.observe(surface)
    layer.addEventListener('webglcontextlost', fail)
    document.addEventListener('visibilitychange', update)
    return () => {
      active = false
      bounds.disconnect()
      visibility.disconnect()
      layer.removeEventListener('webglcontextlost', fail)
      document.removeEventListener('visibilitychange', update)
      fail()
    }
  }, [stage, canvas])
  return { scene, size, visible, failed }
}

export function FitnessReplay() {
  const stage = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLCanvasElement>(null)
  const zoomButton = useRef<HTMLButtonElement>(null)
  const { scene, size, visible, failed } = useTerrain(stage, canvas)
  const [held, setHeld] = useState(false)
  const clock = useFitnessClock(visible, held)
  const { generation, phase, ready, playing, reduced } = clock
  const [exploring, setExploring] = useState(false)
  const [links, setLinks] = useState<LinkMode>('auto')
  const [selected, setSelected] = useState<Candidate | null>(null)
  const [pose, setPose] = useState<CameraPose>(homePose)
  const poseRef = useRef(pose),
    overview = useRef<CameraPose | null>(null)
  const cameraFrame = useRef(0)
  const [labels, setLabels] = useState<Label[]>([])
  const sliderId = useId()
  const scrubPointer = useRef<number | null>(null)
  const group = fitnessReplay[generation],
    score = group[0].fitness
  const fresh = group.filter((p) => p.born === generation && generation > 0)
  const parent = selected && parentOf(selected)
  const changed = Object.keys(homePose).some(
    (k) => Math.abs(homePose[k as keyof CameraPose] - pose[k as keyof CameraPose]) > 0.0001,
  )
  const moved = selected !== null || changed

  const applyPose = useCallback((next: CameraPose) => {
    poseRef.current = next
    setPose(next)
  }, [])
  function stopCamera() {
    cancelAnimationFrame(cameraFrame.current)
    cameraFrame.current = 0
  }
  useEffect(() => () => cancelAnimationFrame(cameraFrame.current), [])
  const cameraTarget = useRef<CameraPose | null>(null)
  useEffect(() => {
    if ((!visible || reduced) && cameraFrame.current && cameraTarget.current) {
      stopCamera()
      applyPose(cameraTarget.current)
    }
  }, [visible, reduced, applyPose])
  function moveTo(target: CameraPose, animate: boolean) {
    stopCamera()
    cameraTarget.current = target
    if (!animate || reduced || !visible) {
      applyPose(target)
      return
    }
    const start = performance.now(),
      from = poseRef.current
    const turn = Math.atan2(Math.sin(target.yaw - from.yaw), Math.cos(target.yaw - from.yaw))
    function step(now: number) {
      const fraction = clamp((now - start) / 320, 0, 1)
      if (fraction >= 1) {
        applyPose(target)
        cameraFrame.current = 0
        return
      }
      const t = 1 - (1 - fraction) ** 3
      const mix = (a: number, b: number) => a + (b - a) * t
      applyPose({
        yaw: from.yaw + turn * t,
        elevation: mix(from.elevation, target.elevation),
        zoom: mix(from.zoom, target.zoom),
        centerX: mix(from.centerX, target.centerX),
        centerY: mix(from.centerY, target.centerY),
        centerZ: mix(from.centerZ, target.centerZ),
      })
      cameraFrame.current = requestAnimationFrame(step)
    }
    cameraFrame.current = requestAnimationFrame(step)
  }
  function leave(animate: boolean) {
    if (overview.current) moveTo(overview.current, animate)
    overview.current = null
    setSelected(null)
  }
  function inspect(p: Candidate, g = generation) {
    clock.seek(Math.max(g, p.born))
    if (!overview.current) overview.current = poseRef.current
    setSelected(p)
    moveTo(focusPose(p, poseRef.current, size.width / size.height), true)
  }
  function zoomNew() {
    if (selected) {
      leave(true)
      return
    }
    const g = Math.max(1, generation)
    const p = fitnessReplay[g].find((c) => c.born === g)
    if (p) inspect(p, g)
  }
  function reset() {
    if (selected) leave(true)
    else moveTo(homePose, true)
  }

  useLayoutEffect(() => {
    if (!visible) return
    try {
      scene?.draw({ generation, phase, pose, selectedId: selected?.id ?? null, links })
      if (!selected) {
        setLabels((old) => (old.length ? [] : old))
        return
      }
      const project = scene ? (p: Candidate) => scene.project(p) : contourProjection(pose, size).project
      const targets = [selected, parent].filter((p): p is Candidate => Boolean(p))
      const next = targets.map((p, i) => {
        const pos = project(p)
        return {
          x: clamp(pos.x, 38, size.width - 38),
          y: clamp(pos.y + (i ? 14 : -36), 2, size.height - 28),
          name: i ? '亲代' : selected.born ? '新解' : '初始个体',
        }
      })
      if (next.length === 2 && Math.abs(next[0].x - next[1].x) < 72 && Math.abs(next[0].y - next[1].y) < 29)
        next[1].y = next[0].y > size.height / 2 ? next[0].y - 30 : next[0].y + 30
      setLabels(next)
    } catch {
      failed.current()
    }
  }, [scene, size, visible, pose, generation, phase, selected, parent, links, failed])

  function manual(next: CameraPose) {
    stopCamera()
    applyPose(next)
  }
  useFitnessGestures(stage, {
    exploring,
    explore: setExploring,
    hold: setHeld,
    rotate(dx, dy) {
      if (scene)
        manual({
          ...poseRef.current,
          yaw: poseRef.current.yaw + dx * 0.008,
          elevation: clamp(poseRef.current.elevation + dy * 0.006, 0.24, 1.3),
        })
      else panFlat(dx, dy)
    },
    pan(dx, dy) {
      if (scene) manual(scene.pan(poseRef.current, dx, dy))
      else panFlat(dx, dy)
    },
    zoom(factor, point) {
      const current = poseRef.current
      if (scene) {
        manual(scene.zoomAt(current, factor, point.x, point.y))
        return
      }
      const zoom = clamp(current.zoom * factor, 0.7, 8)
      const delta = (1 - current.zoom / zoom) / contourProjection(current, size).scale
      manual({
        ...current,
        zoom,
        centerX: clamp(current.centerX + (point.x - size.width / 2) * delta, -5, 5),
        centerZ: clamp(current.centerZ - (point.y - size.height / 2) * delta, -5, 5),
      })
    },
    pick(point, radius) {
      let hit: Candidate | null = null
      if (scene) hit = scene.pick(point.x, point.y, radius)
      else {
        const { project } = contourProjection(poseRef.current, size)
        let nearest = radius
        for (const p of group) {
          const projected = project(p),
            d = Math.hypot(point.x - projected.x, point.y - projected.y)
          if (d < nearest) {
            nearest = d
            hit = p
          }
        }
      }
      if (hit) inspect(hit)
    },
    reset,
    escape: () => {
      leave(true)
      zoomButton.current?.focus({ preventScroll: true })
    },
  })
  function panFlat(dx: number, dy: number) {
    const current = poseRef.current,
      scale = contourProjection(current, size).scale
    manual({
      ...current,
      centerX: clamp(current.centerX - dx / scale, -5, 5),
      centerZ: clamp(current.centerZ + dy / scale, -5, 5),
    })
  }
  function seek(g: number) {
    leave(false)
    clock.seek(clamp(g, 0, last))
  }
  function scrubAt(event: ReactPointerEvent<HTMLInputElement>) {
    const box = event.currentTarget.getBoundingClientRect()
    const chartPosition = ((event.clientX - box.left) * 220) / box.width
    seek(Math.round(((chartPosition - 5) / 210) * last))
  }
  function toggle() {
    leave(false)
    clock.toggle()
  }
  return (
    <figure
      className="fitness-replay"
      data-fitness-lab=""
      data-backend={scene ? 'webgl' : 'contour'}
      data-generation={generation}
      aria-labelledby={sliderId + '-question'}
      data-playing={playing}
      data-camera={selected ? 'detail' : 'overview'}
      data-exploring={exploring}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && selected) {
          leave(true)
          zoomButton.current?.focus()
        }
      }}
    >
      <div className="fitness-display">
        <header className="fitness-heading">
          <div>
            <p>进化计算 · Himmelblau 地形</p>
            <h2 id={sliderId + '-question'}>种群怎样找到高峰？</h2>
          </div>
          <div className="fitness-tools">
            <button
              type="button"
              ref={zoomButton}
              data-zoom=""
              disabled={!ready}
              onClick={zoomNew}
              aria-expanded={!!selected}
            >
              {selected ? '返回全景' : '近看新解'}
            </button>
            {exploring && (
              <button type="button" onClick={() => setExploring(false)}>
                退出探索
              </button>
            )}
            {!selected && moved && (
              <button type="button" onClick={reset}>
                复位视角
              </button>
            )}
          </div>
        </header>
        <div
          className="fitness-plot"
          ref={stage}
          tabIndex={ready ? 0 : -1}
          role="group"
          aria-label={scene ? '三维适应度地形' : '等高线俯视图'}
          aria-describedby={sliderId + '-instructions'}
          data-camera={selected ? 'detail' : 'overview'}
        >
          {!scene && (
            <FitnessContours
              generation={generation}
              phase={phase}
              pose={pose}
              size={size}
              selected={selected}
              links={links}
            />
          )}
          <canvas ref={canvas} aria-hidden="true" />
          {selected &&
            labels.map((label) => (
              <span key={label.name} className="fitness-point-label" style={{ left: label.x, top: label.y }}>
                {label.name}
              </span>
            ))}
        </div>
        {selected && (
          <div className="fitness-inspection" data-inspect="">
            <strong>{selected.born ? `第 ${selected.born} 代入选的新解` : '初始种群个体'}</strong>
            <span>
              x {selected.x.toFixed(3)}　y {selected.y.toFixed(3)}
            </span>
            {parent && (
              <p>
                由适应度 {parent.fitness.toFixed(3)} 的亲代产生，新解适应度{' '}
                <b>{selected.fitness.toFixed(3)}</b>。
              </p>
            )}
            {selected.rank !== null && selected.cutoff !== null ? (
              <p>
                在当代 36 个候选中排第 {selected.rank}，前 18 名入选。入选线 {selected.cutoff.toFixed(3)}。
              </p>
            ) : (
              <p>初始适应度 {selected.fitness.toFixed(3)}，属于第 0 代的 18 个初始个体。</p>
            )}
          </div>
        )}
        <details className="fitness-guide">
          <summary>图例与操作</summary>
          <div className="fitness-legend">
            <span>
              <i />
              种群个体
            </span>
            <span>
              <i className="fitness-born" />
              新入选
            </span>
            <span>
              <i className="fitness-winner" />
              本代最佳
            </span>
          </div>
          <p id={sliderId + '-instructions'}>
            {scene ? '拖动旋转，Shift 拖动平移。' : '拖动平移。'}
            点击图面后滚轮缩放；手机轻点进入探索，双指捏合缩放、同向拖动平移。方向键移动视角，Shift +
            方向键平移，+ / − 缩放，Home 复位，Esc 退出。
          </p>
          <p>连线两端分别是亲代和它产生的新解。峰越高，适应度越好。</p>
          <div className="fitness-options">
            <label>
              亲子连线
              <select value={links} onChange={(e) => setLinks(e.target.value as LinkMode)}>
                <option value="auto">入选时短显</option>
                <option value="all">显示整代</option>
                <option value="off">隐藏</option>
              </select>
            </label>
            <label>
              查看当代个体
              <select
                value={selected?.id ?? ''}
                disabled={!ready}
                onChange={(e) => {
                  if (!e.target.value) {
                    leave(true)
                    return
                  }
                  const p = group.find((c) => c.id === Number(e.target.value))
                  if (p) inspect(p)
                }}
              >
                <option value="">选择个体</option>
                {group.map((p, i) => (
                  <option key={p.id} value={p.id}>
                    第 {i + 1} 名 · {p.fitness.toFixed(3)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </details>
        <p className="fitness-hint">
          {scene ? '拖动旋转 · 点选个体' : '等高线俯视图 · 点选个体'}
          <span>手机轻点探索</span>
        </p>
      </div>
      <div className="fitness-controls">
        <div className="fitness-console-head">
          <h3>演化回放</h3>
          <button type="button" disabled={!ready} onClick={toggle} data-play="">
            {playing ? '暂停' : generation === last ? '重播' : generation ? '继续' : '播放'}
          </button>
        </div>
        <div className="fitness-stats">
          <button
            type="button"
            disabled={!ready}
            data-best=""
            onClick={() => inspect(group[0])}
            className="fitness-score"
          >
            <span>最佳适应度 · 查看点位</span>
            <strong data-score="">{score.toFixed(3)}</strong>
          </button>
          <div>
            <span>本代新入选</span>
            <b data-new="">{generation ? fresh.length : '—'}</b>
          </div>
        </div>
        <div className="fitness-generation">
          <label htmlFor={sliderId}>演化代数</label>
          <output htmlFor={sliderId}>
            {generation} / {last}
          </output>
          <div className="fitness-chart">
            <svg viewBox="0 0 220 54" preserveAspectRatio="none" aria-hidden="true">
              <path d={trace + ' V52 H5Z'} className="fitness-area" />
              <path d={trace} className="fitness-track" />
              <line x1={chartX(generation)} x2={chartX(generation)} y1="1" y2="53" />
              <circle cx={chartX(generation)} cy={chartY(score)} r="3.5" />
            </svg>
            <input
              id={sliderId}
              data-scrub=""
              type="range"
              min={0}
              max={last}
              step={1}
              value={generation}
              disabled={!ready}
              aria-valuetext={`第 ${generation} 代，最佳适应度 ${score.toFixed(3)}`}
              onPointerDown={(e) => {
                if (!e.isPrimary || e.button !== 0) return
                e.preventDefault()
                e.currentTarget.focus({ preventScroll: true })
                e.currentTarget.setPointerCapture(e.pointerId)
                scrubPointer.current = e.pointerId
                scrubAt(e)
              }}
              onPointerMove={(e) => {
                if (scrubPointer.current === e.pointerId) scrubAt(e)
              }}
              onLostPointerCapture={() => {
                scrubPointer.current = null
              }}
              onChange={(e) => seek(e.target.valueAsNumber)}
            />
          </div>
          <div className="fitness-ticks">
            <span>0</span>
            <span>11</span>
            <span>22</span>
          </div>
        </div>
        <p>最佳适应度曲线 · 拖动回看</p>
      </div>
    </figure>
  )
}
