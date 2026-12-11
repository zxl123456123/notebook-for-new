import assert from 'node:assert/strict'
import test from 'node:test'
import { fitnessReplay, focusPose, homePose, parentOf, visibleFrom } from '../src/app/(site)/components/fitness-model.ts'

test('replay preserves the seeded results and the selection record of each surviving child', () => {
  assert.equal(fitnessReplay.length, 23)
  for (const [generation, population] of fitnessReplay.entries()) {
    assert.equal(population.length, 18)
    assert.equal(new Set(population.map(p => p.id)).size, 18)
    for (const point of population) {
      assert.ok(point.born <= generation)
      if (point.born === 0) {
        assert.equal(parentOf(point), null)
        assert.equal(point.rank, null)
        assert.equal(point.cutoff, null)
        continue
      }
      const birthPopulation = fitnessReplay[point.born]
      assert.equal(birthPopulation[point.rank - 1], point)
      assert.equal(point.cutoff, birthPopulation.at(-1).fitness)
      assert.ok(fitnessReplay[point.born - 1].includes(parentOf(point)))
    }
  }
  const seventh = fitnessReplay[7]
  assert.equal(seventh.filter(p => p.born === 7).length, 5)
  assert.deepEqual([
    fitnessReplay[0][0].fitness, seventh[0].fitness, parentOf(seventh[0]).fitness,
    seventh[0].cutoff, fitnessReplay[22][0].fitness,
  ].map(value => value.toFixed(3)), ['49.704', '94.387', '81.600', '71.633', '99.999'])
})

test('focus exposes both real endpoints from narrow and wide viewports', () => {
  for (const aspect of [0.7, 2.3]) {
    for (const child of new Set(fitnessReplay.flat())) {
      const pose = focusPose(child, homePose, aspect)
      assert.ok(pose.zoom > 0 && Number.isFinite(pose.zoom))
      for (const endpoint of [child, parentOf(child)].filter(Boolean)) {
        assert.ok(visibleFrom(endpoint, pose.yaw, pose.elevation))
      }
    }
  }
})
