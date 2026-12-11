import { fitnessReplay, parentOf, type CameraPose, type Candidate } from './fitness-model'

export type LinkMode = 'auto' | 'off' | 'all'
export type Size = { width: number; height: number }
export const clamp = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v))

export function contourProjection(pose: CameraPose, size: Size) {
  const scale = Math.min(size.width, size.height) * 0.085 * pose.zoom || 1
  const project = (p: Candidate) => ({
    x: size.width / 2 + (p.x - pose.centerX) * scale,
    y: size.height / 2 - (p.y - pose.centerZ) * scale,
  })
  return { scale, project }
}

export function FitnessContours({
  generation,
  phase,
  pose,
  size,
  selected,
  links,
}: {
  generation: number
  phase: number
  pose: CameraPose
  size: Size
  selected: Candidate | null
  links: LinkMode
}) {
  const group = fitnessReplay[generation]
  const next = fitnessReplay[generation + 1] || group
  const nextIds = new Set(next.map((p) => p.id))
  const appearing = phase ? next.filter((p) => p.born === generation + 1) : []
  const marks = [...group, ...appearing]
  const { scale, project } = contourProjection(pose, size)
  const corner = {
    x: size.width / 2 - (pose.centerX + 5) * scale,
    y: size.height / 2 + (pose.centerZ - 5) * scale,
  }
  const linked = selected
    ? [selected]
    : [...(links === 'all' ? group.filter((p) => p.born === generation) : []), ...appearing]
  const parent = selected && parentOf(selected)
  return (
    <svg className="fitness-contours" viewBox={`0 0 ${size.width} ${size.height}`} aria-hidden="true">
      <image
        href="/research/fitness-contours.webp"
        x={corner.x}
        y={corner.y}
        width={10 * scale}
        height={10 * scale}
      />
      <g fill="var(--ink)" fontSize="14">
        <text x={corner.x + 10 * scale + 4} y={corner.y + 10 * scale}>
          x
        </text>
        <text x={corner.x - 12} y={corner.y + 12}>
          y
        </text>
      </g>
      {links !== 'off' &&
        linked.map((child) => {
          const ancestor = parentOf(child)
          if (!ancestor) return null
          const a = project(ancestor),
            b = project(child)
          return (
            <line
              key={child.id}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              stroke="#9b5428"
              strokeWidth="2"
              opacity={child.born > generation ? phase : 1}
            />
          )
        })}
      {parent && (
        <circle
          cx={project(parent).x}
          cy={project(parent).y}
          r="5"
          fill="none"
          stroke="#4b4239"
          strokeWidth="2"
        />
      )}
      {[...marks.slice(1), marks[0]].map((p) => {
        const { x, y } = project(p)
        const opacity = p.born > generation ? phase : nextIds.has(p.id) ? 1 : 1 - phase
        const alpha = selected && selected.id !== p.id && parent?.id !== p.id ? opacity * 0.3 : opacity
        return p.id === group[0].id ? (
          <path
            key={p.id}
            d={`M${x} ${y - 5}l5 5-5 5-5-5Z`}
            fill="#ffdb83"
            stroke="#4b3827"
            opacity={alpha}
          />
        ) : (
          <circle
            key={p.id}
            cx={x}
            cy={y}
            r={selected?.id === p.id ? 4 : 2.6}
            fill={p.born > 0 && p.born >= generation ? '#f89b64' : '#e1e9df'}
            stroke="#554b44"
            opacity={alpha}
          />
        )
      })}
    </svg>
  )
}
