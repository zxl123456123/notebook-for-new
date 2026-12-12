export type Candidate = {
  id: number
  x: number
  y: number
  fitness: number
  born: number
  parentId: number | null
  rank: number | null
  cutoff: number | null
}

export function landscapeFitness(x: number, y: number) {
  const cost = (x * x + y - 11) ** 2 + (x + y * y - 7) ** 2
  return 100 / (1 + cost / 40)
}

function createReplay() {
  let state = 395
  const random = () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return (state + 0.5) / 4294967296
  }
  let nextId = 0
  const candidate = (x: number, y: number, born = 0, parentId: number | null = null): Candidate => ({
    id: nextId++, x, y, fitness: landscapeFitness(x, y), born, parentId, rank: null, cutoff: null,
  })
  const rank = (a: Candidate, b: Candidate) => b.fitness - a.fitness || a.x - b.x || a.y - b.y
  function reflect(value: number) {
    while (Math.abs(value) > 5) value = value > 5 ? 10 - value : -10 - value
    return value
  }
  const size = 18
  const lastGeneration = 22
  let population = Array.from({ length: size }, () => candidate(10 * random() - 5, 10 * random() - 5)).sort(rank)
  const history = [population]
  for (let generation = 1; generation <= lastGeneration; generation++) {
    const spread = 1.4 * (1 - generation / lastGeneration) + 0.12
    const children = Array.from({ length: size }, () => {
      const a = population[Math.floor(random() * size)]
      const b = population[Math.floor(random() * size)]
      const parent = a.fitness >= b.fitness ? a : b
      const magnitude = Math.sqrt(-2 * Math.log(random()))
      const angle = 2 * Math.PI * random()
      return candidate(
        reflect(parent.x + spread * magnitude * Math.cos(angle)),
        reflect(parent.y + spread * magnitude * Math.sin(angle)),
        generation, parent.id,
      )
    })
    population = population.concat(children).sort(rank).slice(0, size)
    population.forEach((point, index) => {
      if (point.born === generation) {
        point.rank = index + 1
        point.cutoff = population[size - 1].fitness
      }
    })
    history.push(population)
  }
  return history
}

export const fitnessReplay = createReplay()

export function parentOf(point: Candidate): Candidate | null {
  return fitnessReplay[point.born - 1]?.find(p => p.id === point.parentId) ?? null
}

export type CameraPose = {
  yaw: number; elevation: number; zoom: number
  centerX: number; centerY: number; centerZ: number
}

export const homePose: CameraPose = {
  yaw: -0.45, elevation: 0.52, zoom: 1, centerX: 0, centerY: 1.3, centerZ: 0,
}
export const heightScale = 0.047

// Check the sight line from a point toward the orthographic camera.
export function visibleFrom(point: Candidate, yaw: number, elevation: number) {
  const sx = Math.sin(yaw), sz = Math.cos(yaw), rise = Math.tan(elevation)
  for (let d = 0.14; d < 14.2; d += 0.14) {
    const x = point.x + d * sx, z = point.y + d * sz
    if (Math.abs(x) > 5 || Math.abs(z) > 5) break
    if (landscapeFitness(x, z) * heightScale > point.fitness * heightScale + 0.09 + d * rise) return false
  }
  return true
}

export function focusPose(point: Candidate, current: CameraPose, aspect = 1.6): CameraPose {
  const parent = parentOf(point) ?? point
  let yaw = current.yaw, elevation = 1.35
  search: for (const pitch of [0.82, 1.04, 1.25, 1.35]) {
    for (const offset of [0, -0.55, 0.55, -1.1, 1.1, Math.PI]) {
      const bearing = current.yaw + offset
      if (visibleFrom(point, bearing, pitch) && visibleFrom(parent, bearing, pitch)) {
        yaw = bearing
        elevation = pitch
        break search
      }
    }
  }
  const dx = point.x - parent.x, dz = point.y - parent.y, dy = (point.fitness - parent.fitness) * heightScale
  const horizontal = Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw))
  const vertical = Math.abs(dy * Math.cos(elevation) - (dx * Math.sin(yaw) + dz * Math.cos(yaw)) * Math.sin(elevation))
  const fitHeight = Math.max(4.5, 5 * (Math.abs(Math.cos(yaw)) + Math.abs(Math.sin(yaw))) / aspect)
  return {
    yaw, elevation, zoom: Math.min(3.8, 1.4 * fitHeight / Math.max(0.1, vertical, horizontal / aspect)),
    centerX: (point.x + parent.x) / 2, centerY: (point.fitness + parent.fitness) * heightScale / 2,
    centerZ: (point.y + parent.y) / 2,
  }
}
