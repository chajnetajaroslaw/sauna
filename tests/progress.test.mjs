import test from 'node:test'
import assert from 'node:assert/strict'
import {
  newTracker,
  updateTracker,
  roundMult,
  roundXP,
  levels,
  applyRound,
  readProgress,
  migrateProgress,
  emptyProgress,
  detrain,
  claimMilestones,
  PROGRESS_STORE,
} from '../src/progress.ts'
import { Sauna, readConfig } from '../src/model.ts'

const base = {
  dt: 1,
  indoors: true,
  air: 85,
  core: 37,
  skin: 34,
  limit: 38.2,
  warmth: 0.5,
  dTs: 0,
  water: null,
  heatDose: 0,
  coldDose: 0,
  strain: 0,
  glow: 0,
}
function run(tr, steps) {
  const out = []
  for (const s of steps) {
    const r = updateTracker(tr, { ...base, ...s })
    if (r) out.push(r)
  }
  return out
}
const heat = (n = 150) =>
  Array.from({ length: n }, (_, i) => ({ core: 37 + (1.3 * i) / n, heatDose: (5 * i) / n, skin: 39 }))
const plunge = (n = 20) =>
  Array.from({ length: n }, () => ({ indoors: false, water: 2, skin: 8, coldDose: 0.9, core: 38 }))
const rest = (n = 40) =>
  Array.from({ length: n }, () => ({ indoors: false, skin: 31, warmth: 0.6, core: 37.6, heatDose: 5, coldDose: 0.9, glow: 0.5 }))

test('A full hot-to-cold round is detected; heat-only or cold-only is not', () => {
  const tr = newTracker()
  const rounds = run(tr, [...heat(), ...plunge(), ...rest()])
  assert.equal(rounds.length, 1)
  assert.ok(rounds[0].qHeat > 0.9 && rounds[0].qCold > 0.9 && rounds[0].qRest > 1)
  assert.equal(tr.done, 1)
  // Heat only, then walking around outside warm.
  assert.equal(run(newTracker(), [...heat(), ...rest()]).length, 0)
  // Cold only.
  assert.equal(run(newTracker(), [...plunge(), ...rest()]).length, 0)
  // Re-entering the sauna completes the cooling phase too.
  assert.equal(run(newTracker(), [...heat(), ...plunge(), { core: 37.6 }]).length, 1)
})

test('A stalled round aborts after 5 game minutes', () => {
  const tr = newTracker()
  run(tr, heat())
  assert.equal(tr.phase, 'HeatDone')
  run(tr, Array.from({ length: 301 }, () => ({ indoors: false, skin: 30 })))
  assert.equal(tr.phase, 'Idle')
})

test('Diminishing returns: the 6th round of a session gives < 30 % of the 1st', () => {
  const q = { qHeat: 1, qCold: 1, qRest: 1 }
  assert.ok(roundXP(q, 5, false, 1).heat < 0.3 * roundXP(q, 0, false, 1).heat)
  assert.ok(roundMult(0) === 1 && roundMult(9) === 0.25)
  assert.ok(roundXP(q, 0, true, 1).heat > roundXP(q, 0, false, 1).heat)
  assert.equal(roundXP(q, 0, false, 0.5).heat, 0.5)
})

test('heatA is monotonic, below 1, and about 0.39 after 10 perfect rounds', () => {
  const p = emptyProgress()
  const r = { qHeat: 1, qCold: 1, qRest: 1, plungeS: 20 }
  let prev = 0
  for (let i = 0; i < 10; i++) {
    applyRound(p, r, 0, false, 1, '2026-12-14')
    const h = levels(p).heatA
    assert.ok(h > prev && h < 1)
    prev = h
  }
  assert.ok(Math.abs(prev - 0.39) < 0.01, String(prev))
  assert.equal(p.rounds, 10)
  assert.equal(p.history.length, 10)
  assert.deepEqual(claimMilestones(p), ['First löyly round', '5 rounds · Bench regular'])
  assert.deepEqual(claimMilestones(p), [])
})

test('readProgress tolerates null, garbage, v0 and future fields', () => {
  assert.deepEqual(readProgress(null), emptyProgress())
  assert.deepEqual(readProgress('{not json'), emptyProgress())
  assert.deepEqual(readProgress('[1,2]'), emptyProgress())
  const v0 = migrateProgress({ heat: 4, cold: 2, round: 3 })
  assert.deepEqual([v0.heatXP, v0.coldXP, v0.rounds, v0.v], [4, 2, 3, 1])
  const future = readProgress(
    JSON.stringify({ v: 2, heatXP: 5, coldXP: -3, rounds: 'x', milestones: ['a', 1, 'a'], shiny: true }),
  )
  assert.deepEqual([future.heatXP, future.coldXP, future.rounds], [5, 0, 0])
  assert.deepEqual(future.milestones, ['a'])
  assert.notEqual(PROGRESS_STORE, 'loyly-design-v1')
})

test('Detraining never drops below 50 % of peak', () => {
  const p = emptyProgress()
  Object.assign(p, { heatXP: 40, coldXP: 30, peakHeatXP: 40, peakColdXP: 30, lastPlayedDay: '2025-01-01' })
  assert.ok(detrain(p, '2026-12-14'))
  assert.equal(p.heatXP, 20)
  assert.equal(p.coldXP, 15)
  const q = emptyProgress()
  Object.assign(q, { heatXP: 10, peakHeatXP: 10, lastPlayedDay: '2026-12-10' })
  assert.equal(detrain(q, '2026-12-14'), false)
  assert.equal(q.heatXP, 10)
})

test('Adaptation survives a new session and changes the body', () => {
  const c = readConfig({})
  const s = new Sauna()
  s.adapt = { heatA: 1, coldA: 1 }
  s.start(c)
  assert.deepEqual(s.adapt, { heatA: 1, coldA: 1 })
  assert.ok(Math.abs(s.heatLimit - 38.55) < 1e-9)
  c.adaptationFx = false
  assert.ok(Math.abs(s.traits(c).heatA) < 1e-9)
})

test('A played round inside the Sauna emits a round event', () => {
  const c = readConfig({ speed: 0 })
  const s = new Sauna()
  s.start(c)
  Object.assign(s, { air: 95, wall: 85, stones: 300 })
  let t = 0
  while (s.body.core < s.heatLimit && t < 600) {
    s.step(1 / 60, c)
    s.air = 95
    t += 1 / 60
  }
  assert.equal(s.tracker.phase, 'HeatDone')
  s.outdoors = s.swimming = true
  for (let i = 0; i < 60 * 15; i++) s.step(1 / 60, c)
  s.swimming = false
  for (let i = 0; i < 60 * 20; i++) s.step(1 / 60, c)
  assert.ok(!s.events.some((e) => e.kind === 'round'))
  // Back into the heat completes the round.
  s.outdoors = false
  s.step(1 / 60, c)
  const ev = s.events.find((e) => e.kind === 'round')
  assert.ok(ev, 'round completed')
  assert.ok(ev.round.qHeat > 0.5 && ev.round.qCold > 0.5)
})
