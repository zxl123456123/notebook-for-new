export type Candidate = { x: number; y: number; fitness: number }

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
  const candidate = (x: number, y: number): Candidate => ({ x, y, fitness: landscapeFitness(x, y) })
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
      )
    })
    population = population.concat(children).sort(rank).slice(0, size)
    history.push(population)
  }
  return history
}

export const fitnessReplay = createReplay()
