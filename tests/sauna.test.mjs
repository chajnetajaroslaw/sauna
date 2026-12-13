import test from 'node:test'
import assert from 'node:assert/strict'
import { Sauna, defaults, dimensions, sky, walkArea } from '../src/model.ts'
function session(options = {}) {
  const c = { ...defaults, ...options },
    s = new Sauna()
  const advance = (seconds) => {
    for (let i = 0; i < seconds * 60; i++) s.step(1 / 60, c)
  }
  const act = (a) => s.act(a, c)
  return { s, c, advance, act }
}
test('A cold pour drains without flash boiling', () => {
  const { s, act, advance } = session()
  act('pour')
  advance(2)
  assert.equal(s.water, 1800)
  assert.equal(s.steam, 0)
  assert.ok(s.wet > 0.4)
  advance(0.3)
  act('refill')
  advance(2)
  assert.equal(s.water, 2000)
})
test('Hot stones exchange heat for a plume, humidity and aroma', () => {
  const { s, advance, act } = session({ aroma: 2 })
  act('wood')
  advance(1.2)
  act('light')
  advance(55)
  const air = s.air,
    stones = s.stones,
    rh = s.humidity
  assert.ok(air > 65 && air < 95)
  act('pour')
  advance(2)
  assert.ok(s.steam > 0.5 && s.stones < stones - 15 && s.humidity > rh + 2)
  assert.equal(s.streak, 1)
  assert.equal(s.scentId, 2)
  advance(30)
  assert.ok(s.steam < 0.01)
})
test('Exhausted fire requires wood and relighting', () => {
  const { s, advance, act } = session()
  act('wood')
  advance(1.2)
  act('light')
  advance(205)
  assert.equal(s.fuel, 0)
  assert.ok(!s.lit)
  act('light')
  assert.ok(!s.lit)
  act('wood')
  advance(1.2)
  act('light')
  assert.ok(s.lit)
  advance(1)
  const snapshot = structuredClone({ ...s, paused: true })
  act('pause')
  advance(10)
  assert.deepEqual({ ...s }, snapshot)
})
test('Larger, equally fired rooms warm slower and fit more seats', () => {
  const a = session({ width: 3.4, depth: 3.6, layout: 0 }),
    b = session({ width: 6.4, depth: 6, layout: 2 })
  for (const run of [a, b]) {
    run.act('wood')
    run.advance(1.2)
    run.act('light')
    run.advance(50)
  }
  assert.ok(a.s.air > b.s.air)
  assert.ok(dimensions(a.c).seats.length < dimensions(b.c).seats.length)
  for (const width of [3.4, 4.4, 6.4])
    for (const layout of [0, 1, 2])
      for (const depth of [3.6, 4, 6]) {
        const { w, rear, seats } = dimensions({
          ...defaults,
          width,
          depth,
          layout,
        })
        assert.equal(new Set(seats.map((q) => q.id)).size, seats.length)
        for (const seat of seats)
          assert.ok(Math.abs(seat.x) < w && seat.z > rear && seat.z < 2)
      }
})
test('Seasonal weather, sun position, accelerated years and held time', () => {
  const { advance, c } = session({ hour: 23.99, annual: true })
  assert.equal(sky(c).weather, 2)
  assert.equal(sky(c).day, 0)
  advance(2)
  assert.equal(c.season, 1)
  assert.equal(sky(c).weather, 3)
  c.hour = 12
  c.speed = 0
  advance(15)
  assert.equal(c.hour, 12)
  assert.equal(sky(c).day, 1)
})

test('A new stove requires a completed load before ignition', () => {
  const { s, c, act, advance } = session()
  assert.equal(s.fuel, 0)
  assert.equal(act('light'), 'Add firewood first')
  assert.equal(s.lit, false)
  act('wood')
  act('light')
  assert.equal(s.lit, false)
  assert.equal(s.fireboxLoad, 0)
  advance(1.1)
  assert.equal(s.fireboxLoad, 1)
  act('light')
  assert.ok(s.lit)
  const estimate = s.burnSeconds(c.draft)
  advance(Math.floor(estimate) - 1)
  assert.ok(s.lit)
  advance(3)
  assert.equal(s.fireState, 'Fire out')
})
test('Every floor spawn and bench exit has clear steps in all directions', () => {
  for (let wi = 34; wi <= 64; wi++)
    for (let di = 36; di <= 60; di++)
      for (const layout of [0, 1, 2]) {
        const c = { ...defaults, width: wi / 10, depth: di / 10, layout }
        const floor = walkArea(c)
        const { w, rear, seats, sx, sz, bx, bz } = dimensions(c)
        for (const p of [floor.spawn, ...seats.map((q) => floor.landing(q))]) {
          assert.ok(floor.allowed(p.x, p.z))
          for (const dx of [-0.12, 0, 0.12])
            for (const dz of [-0.12, 0, 0.12]) {
              assert.ok(
                floor.allowed(p.x + dx, p.z + dz),
                [wi, di, layout, p.x, p.z, dx, dz].join(','),
              )
            }
        }
        for (const [x, z] of [
          [-w, 0],
          [0, rear + 0.24],
          [sx, sz],
          [bx, bz],
        ])
          assert.ok(!floor.allowed(x, z))
      }
})

test('Oils dosed into the bucket travel with the ladle and blend in the air', () => {
  const { s, c, advance, act } = session()
  assert.equal(s.dose('pine', 3), true)
  assert.equal(s.dose('citrus', 1), true)
  assert.equal(s.concentration, 2)
  assert.ok(s.swirl > 0.9)
  // A 200 ml scoop from 2 L carries a tenth of every oil.
  s.scoop(c)
  assert.ok(Math.abs(s.loadedMix.pine - 0.3) < 1e-9)
  assert.ok(Math.abs(s.bucketMix.pine - 2.7) < 1e-9)
  s.unscoop()
  assert.ok(Math.abs(s.bucketMix.pine - 3) < 1e-9)
  act('wood')
  advance(1.2)
  act('light')
  advance(55)
  for (let i = 0; i < 4; i++) {
    act('pour')
    advance(2.3)
  }
  assert.ok(s.aromas.pine > s.aromas.citrus && s.aromas.citrus > 0)
  assert.equal(s.scentId, 5)
  // Refilling dilutes the oils instead of removing them.
  const before = s.concentration
  act('refill')
  advance(1.6)
  assert.ok(s.concentration < before && s.concentration > 0)
  s.water = 0
  assert.equal(s.dose('pine'), false)
})
