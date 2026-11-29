type Point = { x: number; y: number; z: number }
type Screen = { x: number; y: number }
type Line = [Point, Point]
type Tile = {
  corners: number[]
  contours: Line[]
  trail: Line[]
  fill: string
  mesh: string
}

const low = -1
const span = 2

function height(x: number, y: number) {
  const hill = (cx: number, cy: number, wx: number, wy: number, skew: number) =>
    Math.exp(-(((x - cx + (y - cy) * skew) / wx) ** 2 + ((y - cy) / wy) ** 2))
  return 0.06
    + 0.87 * hill(-0.37, -0.15, 0.28, 0.47, -0.31)
    + 0.64 * hill(0.32, -0.43, 0.31, 0.34, 0.47)
    + 0.53 * hill(0.47, 0.35, 0.31, 0.37, -0.45)
    + 0.18 * hill(-0.53, 0.61, 0.28, 0.25, 0.45)
    + 0.02 * Math.sin(8 * x + 4 * y) * Math.cos(5 * y)
}

function surfacePoint(x: number, y: number, lift = 0): Point {
  return { x, y, z: height(x, y) + lift }
}

function trace(t: number): Point {
  const x = -0.86 + 1.61 * t
  const y = 0.44 - 0.78 * Math.sin(t * Math.PI) + 0.18 * Math.sin(t * Math.PI * 3)
  return surfacePoint(x, y, 0.012)
}

function tileOf(point: Point, steps: number) {
  const index = (v: number) => Math.max(0, Math.min(steps - 1, Math.floor((v - low) * steps / span)))
  return index(point.y) * steps + index(point.x)
}

function contours(corners: Point[]): Line[] {
  const lines: Line[] = []
  const zs = corners.map((p) => p.z)
  const interval = 0.051
  for (let level = Math.ceil(Math.min(...zs) / interval) * interval; level < Math.max(...zs); level += interval) {
    const hits: Point[] = []
    for (let i = 0; i < 4; i++) {
      const a = corners[i]
      const b = corners[(i + 1) % 4]
      if ((a.z < level) === (b.z < level)) continue
      const t = (level - a.z) / (b.z - a.z)
      hits.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: level })
    }
    for (let i = 1; i < hits.length; i += 2) lines.push([hits[i - 1], hits[i]])
  }
  return lines
}

function terrain(steps: number) {
  const stride = steps + 1
  const vertices: Point[] = []
  const tiles: Tile[] = []
  for (let row = 0; row <= steps; row++) {
    for (let col = 0; col <= steps; col++) {
      vertices.push(surfacePoint(low + span * col / steps, low + span * row / steps))
    }
  }
  for (let row = 0; row < steps; row++) {
    for (let col = 0; col < steps; col++) {
      const i = row * stride + col
      const corners = [i, i + 1, i + stride + 1, i + stride]
      const points = corners.map((idx) => vertices[idx])
      const elevation = points.reduce((sum, p) => sum + p.z, 0) / 4
      const dx = (points[1].z - points[0].z) * steps / span
      const dy = (points[3].z - points[0].z) * steps / span
      const light = Math.max(0, (0.38 + dx * 0.68 - dy * 0.16) / Math.hypot(1, dx, dy))
      const shade = elevation * 0.53 + light * 0.49
      tiles.push({
        corners,
        contours: contours(points),
        trail: [],
        fill: `rgb(${Math.round(234 - shade * 151)}, ${Math.round(231 - shade * 108)}, ${Math.round(202 - shade * 105)})`,
        mesh: `rgba(43, 81, 61, ${0.17 + light * 0.23 + elevation * 0.1})`,
      })
    }
  }
  let a = trace(0)
  for (let i = 1; i <= 150; i++) {
    const b = trace(i / 150)
    tiles[tileOf({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: 0 }, steps)].trail.push([a, b])
    a = b
  }
  return { vertices, tiles }
}

export function createTerrainRenderer(ctx: CanvasRenderingContext2D, steps: number) {
  const { vertices, tiles } = terrain(steps)
  const projected = vertices.map(() => ({ x: 0, y: 0 }))
  return (width: number, h: number, angle: number, flat: number, phase: number) => {
    const yaw = angle
    const pitch = 0.47 + flat * (Math.PI / 2 - 0.47)
    const ca = Math.cos(yaw)
    const sa = Math.sin(yaw)
    const cp = Math.cos(pitch)
    const sp = Math.sin(pitch)
    const project = (p: Point, target: Screen = { x: 0, y: 0 }): Screen => {
      const x = p.x * 1.33
      const y = p.y * 0.85
      target.x = x * ca - y * sa
      target.y = (x * sa + y * ca) * sp - p.z * cp
      return target
    }
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
    for (let i = 0; i < vertices.length; i++) {
      const p = project(vertices[i], projected[i])
      minX = Math.min(minX, p.x)
      maxX = Math.max(maxX, p.x)
      minY = Math.min(minY, p.y)
      maxY = Math.max(maxY, p.y)
    }
    const scale = Math.min(width * 0.93 / (maxX - minX), h * 0.91 / (maxY - minY))
    const offsetX = (width - (minX + maxX) * scale) / 2
    const offsetY = (h - (minY + maxY) * scale) / 2
    ctx.clearRect(0, 0, width, h)
    ctx.save()
    ctx.translate(offsetX, offsetY)
    ctx.scale(scale, scale)
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'

    const line = (a: Screen, b: Screen) => {
      ctx.moveTo(a.x, a.y)
      ctx.lineTo(b.x, b.y)
    }
    const drawLines = (lines: Line[], color: string, weight: number) => {
      if (!lines.length) return
      ctx.strokeStyle = color
      ctx.lineWidth = weight / scale
      ctx.beginPath()
      for (const [a, b] of lines) line(project(a), project(b))
      ctx.stroke()
    }
    // Draw the farthest rows and columns first so nearer slopes hide their mesh and trace.
    for (let r = 0; r < steps; r++) {
      const row = ca >= 0 ? r : steps - r - 1
      for (let c = 0; c < steps; c++) {
        const col = sa >= 0 ? c : steps - c - 1
        const id = row * steps + col
        const tile = tiles[id]
        const a = projected[tile.corners[0]]
        const b = projected[tile.corners[1]]
        const d = projected[tile.corners[2]]
        const e = projected[tile.corners[3]]
        ctx.beginPath()
        ctx.moveTo(a.x, a.y)
        ctx.lineTo(b.x, b.y)
        ctx.lineTo(d.x, d.y)
        ctx.lineTo(e.x, e.y)
        ctx.closePath()
        ctx.fillStyle = tile.fill
        ctx.fill()
        ctx.strokeStyle = tile.fill
        ctx.lineWidth = 0.68 / scale
        ctx.stroke()
        if (row % 2 === 0 || col % 2 === 0 || row === steps - 1 || col === steps - 1) {
          ctx.beginPath()
          if (row % 2 === 0) line(a, b)
          if (col % 2 === 0) line(a, e)
          if (row === steps - 1) line(e, d)
          if (col === steps - 1) line(b, d)
          ctx.lineWidth = 0.74 / scale
          ctx.strokeStyle = tile.mesh
          ctx.globalAlpha = 1 - flat * 0.72
          ctx.stroke()
          ctx.globalAlpha = 1
        }
        drawLines(tile.contours, 'rgba(46,79,58,0.61)', 0.85 + flat * 0.35)
        drawLines(tile.trail, '#9d4b29', 1.85)
      }
    }
    for (const start of [0.14, 0.65, 0.96]) {
      const point = trace(start + 0.033 * Math.sin(phase + start * 3))
      // Test the sightline against the surface before painting a full, unclipped marker.
      let hidden = false
      for (let distance = 0.025; distance < 3; distance += 0.025) {
        const x = point.x + distance * sa / 1.33
        const y = point.y + distance * ca / 0.85
        const rayHeight = point.z + distance * Math.tan(pitch)
        if (Math.abs(x) > 1 || Math.abs(y) > 1 || rayHeight > 1.1) break
        if (height(x, y) > rayHeight + 0.008) {
          hidden = true
          break
        }
      }
      if (hidden) continue
      const { x, y } = project(point)
      ctx.beginPath()
      ctx.arc(x, y, 7.5 / scale, 0, Math.PI * 2)
      ctx.fillStyle = 'rgba(182,99,50,0.23)'
      ctx.fill()
      ctx.fillStyle = '#ffd6a0'
      ctx.strokeStyle = '#a56037'
      ctx.lineWidth = 1.1 / scale
      ctx.beginPath()
      ctx.arc(x, y, 3.9 / scale, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    }
    ctx.restore()
  }
}
