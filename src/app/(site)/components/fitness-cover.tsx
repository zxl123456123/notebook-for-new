'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useId, useState } from 'react'
import { fitnessReplay, landscapeFitness, parentOf, type Candidate } from './fitness-model'
import './fitness-cover.css'

// Orthographic view of the two foreground peaks in fitness-peaks.webp.
const yaw = -0.35
const elevation = 0.51

function project(x: number, y: number) {
  const z = y - 2.65
  const depth = x * Math.sin(yaw) + z * Math.cos(yaw)
  const height = 4.11 * landscapeFitness(x, y) / 100
  return {
    x: 380 + 60 * (x * Math.cos(yaw) - z * Math.sin(yaw)),
    y: 252 + 47 * (depth * Math.sin(elevation) - height * Math.cos(elevation)),
  }
}

function segment(parent: Candidate, child: Candidate) {
  // Sample the relation along the surface. Only the endpoints are candidates.
  const samples = Array.from({ length: 65 }, (_, index) => {
    const t = index / 64
    const point = project(parent.x + (child.x - parent.x) * t, parent.y + (child.y - parent.y) * t)
    return point.x.toFixed(2) + ',' + point.y.toFixed(2)
  })
  return {
    path: 'M' + samples.join(' '),
    start: project(parent.x, parent.y),
    end: project(child.x, child.y),
  }
}

function coverBranches() {
  const left = fitnessReplay[1]?.[1]
  const right = fitnessReplay[1]?.[0]
  const leftLeader = fitnessReplay[9]?.[0]
  const rightLeader = fitnessReplay[12]?.[0]
  if (!left || !right || !leftLeader || !rightLeader) return []
  const leftRoot = parentOf(left)
  const rightRoot = parentOf(right)
  if (!leftRoot || !rightRoot || parentOf(leftLeader) !== left || parentOf(rightLeader) !== right) return []

  return [
    { step: 'left', ...segment(leftRoot, left) },
    { step: 'right', ...segment(rightRoot, right) },
    { step: 'left-lead', ...segment(left, leftLeader) },
    { step: 'right-lead', ...segment(right, rightLeader) },
  ]
}

const branches = coverBranches()

export function FitnessCover() {
  const description = useId()
  const [loaded, setLoaded] = useState(false)
  const [still, setStill] = useState(false)

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const stop = () => setStill(true)
    if (motion.matches) stop()
    else motion.addEventListener('change', stop, { once: true })
    return () => motion.removeEventListener('change', stop)
  }, [])

  return (
    <Link className="fitness-cover" href="/evolution" prefetch={false} aria-describedby={description}>
      <span className="fitness-landscape" aria-hidden="true">
        <Image src="/research/fitness-peaks.webp" width={1520} height={680} alt="" loading="eager"
          unoptimized onLoad={() => setLoaded(true)} />
        {loaded && branches.length > 0 && (
          <svg viewBox="0 0 760 340" className={still ? undefined : 'fitness-story'}>
            {branches.map(({ step, path, start, end }) => (
              <g key={step} data-step={step}>
                <path className="cover-shadow" d={path} pathLength="1" />
                <path className="cover-trace" d={path} pathLength="1" />
                <path className="cover-tip" d={path} pathLength="1" />
                {(step === 'left' || step === 'right') && <circle cx={start.x} cy={start.y} r="3.4" />}
                <circle className="cover-child" cx={end.x} cy={end.y} r="3.4" />
                {step !== 'left' && (
                  <g className="cover-leader" transform={`translate(${end.x}, ${end.y})`}>
                    <circle className="cover-ripple" r="9" />
                    <circle className="cover-ring" r="9" />
                    <circle className="cover-light" r="4.6" />
                  </g>
                )}
              </g>
            ))}
          </svg>
        )}
      </span>
      <span className="fitness-caption">
        哪条路径会先找到更好的解？
        <span>观看完整回放 <span aria-hidden="true">→</span></span>
      </span>
      <span id={description} hidden>两条分支同时探索。右峰率先找到更好的解，左峰反超，随后右峰再次领先。</span>
    </Link>
  )
}
