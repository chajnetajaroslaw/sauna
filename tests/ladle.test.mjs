import test from 'node:test'
import assert from 'node:assert/strict'
import { Sauna, defaults, readConfig } from '../src/model.ts'
import {
  critStep,
  dampedStep,
  flowRate,
  heightSpeed,
  HOVER_MIN,
  HOVER_MAX,
  HOVER_DEFAULT,
  splitLook,
  StoneGrid,
  StreamPool,
  HIT_STONE,
  HIT_FLOOR,
  HIT_STEEL,
} from '../src/ladle.ts'

test('critStep is frame-rate independent and does not overshoot', () => {
  const a = { x: 0, v: 0 },
    b = { x: 0, v: 0 }
  critStep(a, 1, 16, 0.1)
  for (let i = 0; i < 10; i++) critStep(b, 1, 16, 0.01)
  assert.ok(Math.abs(a.x - b.x) < 1e-9)
  const s = { x: 0, v: 0 }
  let max = 0
  for (let i = 0; i < 300; i++) {
    critStep(s, 1, 16, 1 / 60)
    max = Math.max(max, s.x)
  }
  assert.ok(max <= 1 + 1e-9)
  const t = { x: 0, v: 0 }
  for (let i = 0; i < 18; i++) critStep(t, 1, 16, 1 / 60)
  assert.ok(t.x > 0.95, 'settles in about 0.3 s')
})

test('dampedStep with zeta 0.7 overshoots a little', () => {
  const s = { x: 0, v: 0 }
  let max = 0
  for (let i = 0; i < 240; i++) {
    dampedStep(s, 1, 10, 0.7, 1 / 60)
    max = Math.max(max, s.x)
  }
  assert.ok(max > 1.02 && max < 1.1, 'overshoot ' + max)
})

test('flowRate needs tilt, rises with tilt, full ladle spills sooner', () => {
  assert.equal(flowRate(0.1, 200, 200), 0)
  assert.equal(flowRate(1, 0, 200), 0)
  let last = 0
  for (let t = 0; t <= 1; t += 0.05) {
    const q = flowRate(t, 200, 200)
    assert.ok(q >= last)
    last = q
  }
  assert.ok(flowRate(0.35, 200, 200) > flowRate(0.35, 100, 200))
})

test('full tilt pours steadily at the default scoop size and conserves water', () => {
  for (const hz of [20, 60, 144]) {
    const s = new Sauna()
    s.scoop(defaults)
    let t = 0, sum = 0
    while (s.loaded && t < 10) {
      sum += s.pourFrom(flowRate(1, s.loaded, defaults.dose) / hz)
      t += 1 / hz
    }
    assert.ok(t > 2.4 && t < 3.1, 'seconds: ' + t)
    assert.ok(Math.abs(sum - defaults.dose) < 1e-8)
  }
})

test('heightSpeed and ladlePourSpeed scale manual pour rate cleanly', () => {
  assert.ok(Math.abs(heightSpeed(HOVER_MIN) - 0.75) < 1e-9)
  assert.ok(Math.abs(heightSpeed(HOVER_DEFAULT) - 1) < 1e-9)
  assert.ok(Math.abs(heightSpeed(HOVER_MAX) - 1.5) < 1e-9)
  assert.equal(heightSpeed(0), heightSpeed(HOVER_MIN))
  assert.equal(heightSpeed(2), heightSpeed(HOVER_MAX))
  const low = flowRate(1, 200, 200, heightSpeed(HOVER_MIN))
  const mid = flowRate(1, 200, 200, heightSpeed(HOVER_DEFAULT))
  const high = flowRate(1, 200, 200, heightSpeed(HOVER_MAX))
  assert.ok(low < mid && mid < high)
  assert.ok(Math.abs(high / mid - 1.5) < 1e-9)
  assert.equal(flowRate(1, 200, 200, 0), 0)
  assert.equal(readConfig({}).ladlePourSpeed, 1)
  assert.equal(readConfig({ ladlePourSpeed: 0.1 }).ladlePourSpeed, 0.5)
  assert.equal(readConfig({ ladlePourSpeed: 9 }).ladlePourSpeed, 2.5)
  assert.equal(readConfig({ ladlePourSpeed: 1.4 }).ladlePourSpeed, 1.4)
})

test('a partial pour only returns unused oil, local heat and wetness reset with the session', () => {
  const c = { ...defaults }
  const s = new Sauna()
  s.start(c)
  s.stones = 200
  s.dose('juniper', 10)
  s.scoop(c)
  const g = s.grid
  const cell = g.cellAt(g.cx, g.cz)
  const before = s.stoneTempAt(g.cx, g.cz)
  s.pourHit(HIT_STONE, cell, s.pourFrom(100))
  s.unscoop()
  assert.equal(s.water, 1900)
  assert.equal(s.bucketMix.juniper, 9.5)
  c.ladleSteer = false
  s.step(1/60, c)
  assert.ok(s.stoneTempAt(g.cx, g.cz) < before)
  assert.ok(g.totalFilm > 0 && g.boilRate > 0)
  s.start(c)
  assert.ok(g.sleeping && g.totalFilm === 0 && g.deficit[cell] === 0)
})

test('splitLook gives inward motion to the ladle and outward past the edge to the camera', () => {
  const out = [0, 0, 0, 0]
  splitLook(0.3, 0, -0.01, 0, out)
  assert.equal(out[0], -0.01)
  assert.ok(Math.abs(out[2]) < 1e-12)
  splitLook(0.36, 0, 0.01, 0, out)
  assert.ok(Math.abs(out[0]) < 1e-9)
  assert.ok(Math.abs(out[2] - 0.01) < 1e-9)
})

test('stone grid: spreading water boils more than dumping it on one stone', () => {
  const one = new StoneGrid(),
    many = new StoneGrid()
  one.setCentre(0, 0)
  many.setCentre(0, 0)
  const centre = one.cellAt(0, -0.142 * 2)
  let a = 0,
    b = 0
  for (let t = 0; t < 2; t += 1 / 60) {
    if (t < 0.6) {
      one.addWater(centre, 200 / 36)
      many.spread(0, -0.1, 200 / 36, 8)
    }
    a += one.step(1 / 60, 350, true)
    b += many.step(1 / 60, 350, true)
  }
  assert.ok(b > a * 1.3, `spread ${b.toFixed(1)} vs one ${a.toFixed(1)}`)
})

test('stone grid: cold stones do not boil, deficit recovers, flue is masked', () => {
  const g = new StoneGrid()
  g.setCentre(0, 0)
  const k = g.cellAt(0, 0)
  g.addWater(k, 50)
  assert.equal(g.step(0.1, 60, true), 0)
  const h = new StoneGrid()
  h.addWater(h.cellAt(0, 0), 40)
  h.step(0.5, 350, true)
  const peak = h.deficit[h.cellAt(0, 0)]
  assert.ok(peak > 5)
  for (let t = 0; t < 12; t += 1 / 30) h.step(1 / 30, 350, true)
  assert.ok(h.deficit[h.cellAt(0, 0)] < peak * 0.1)
  // Flue gap: j > 0 and |i| <= 1.
  assert.equal(g.cellAt(0, 0.142), -1)
  assert.equal(g.cellAt(0.118, 0.284), -1)
})

const world = { sx: 0, sz: 0, stoveHX: 0.5, stoveHZ: 0.45, stoveTop: 0.98, bx: 2, bz: 2, bucketR: 0.2, bucketTop: 0.7 }

test('stream parcels fall ballistically onto the right stone', () => {
  const g = new StoneGrid()
  g.setCentre(0, 0)
  const pool = new StreamPool(32)
  const target = g.cellAt(0.236, -0.142)
  const y0 = g.top[target] + 0.3
  pool.emit(0.236, y0, -0.142, 0, 0, 0, 2, false)
  let hit = null,
    t = 0
  while (!hit && t < 2) {
    pool.step(1 / 240, g, world, (kind, cell) => (hit = { kind, cell, t }))
    t += 1 / 240
  }
  assert.equal(hit.kind, HIT_STONE)
  assert.equal(hit.cell, target)
  const expect = Math.sqrt((2 * 0.3) / 9.81)
  assert.ok(Math.abs(hit.t - expect) / expect < 0.08)
})

test('off-pile parcels land on steel or floor, and the pool never grows', () => {
  const g = new StoneGrid()
  const pool = new StreamPool(16)
  const kinds = []
  pool.emit(0.45, 1.3, 0.4, 0, 0, 0, 1, false)
  pool.emit(1.2, 1.3, 0, 0, 0, 0, 1, false)
  for (let i = 0; i < 400; i++) pool.step(1 / 120, g, world, (k) => kinds.push(k))
  assert.deepEqual(kinds.sort(), [HIT_STEEL, HIT_FLOOR].sort())
  for (let i = 0; i < 10000; i++) pool.emit(0, 2, 0, 0, 0, 0, 1, false)
  assert.equal(pool.x.length, 16)
  assert.ok(pool.alive <= 16)
})
