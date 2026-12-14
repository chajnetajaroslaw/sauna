import test from 'node:test'
import assert from 'node:assert/strict'
import {
  Sauna,
  readConfig,
  dimensions,
  walkArea,
  splitImpact,
} from '../src/model.ts'
import { levels, channel, ground } from '../src/levels.ts'
function session(options = {}) {
  const c = readConfig({ speed: 0, ...options }),
    s = new Sauna()
  const advance = (n) => {
    for (let i = 0; i < 60 * n; i++) s.step(1 / 60, c)
  }
  return { s, c, advance }
}
test('An open doorway is connected for every room and both levels', () => {
  for (let level = 0; level < levels.length; level++)
    for (let width = 34; width <= 64; width++)
      for (const layout of [0, 1, 2])
        for (const depth of [3.6, 4, 6]) {
          const c = readConfig({ width: width / 10, depth, layout, level })
          const { door, rear, w, seats } = dimensions(c),
            area = walkArea(c)
          assert.ok(!area.allowed(door, rear))
          assert.ok(door + 0.58 < w - 0.53)
          for (let dz = -1.42; dz < 0.97; dz += 0.04)
            assert.ok(
              area.allowed(door, rear + dz, true),
              [level, width, layout, depth, dz].join(','),
            )
          assert.ok(seats.some((q) => q.height < 0.5))
          assert.ok(!area.allowed(w, rear + 0.54, true))
          const x = channel(levels[level], -2)
          assert.ok(area.allowed(x, -2) && ground(levels[level], x, -2) < -2)
        }
})
test('Steam accumulates under the ceiling, rolls down and escapes the door', () => {
  const sealed = session({ vent: 0, aroma: 4, dose: 350 })
  const { s, c, advance } = sealed
  Object.assign(s, { stones: 360, air: 85, wall: 70 })
  for (let i = 0; i < 3; i++) {
    s.act('pour', c)
    advance(2.4)
  }
  assert.ok(s.ceilingSteam > 2 && s.mist > 0.3)
  const { ceilingSteam, mist } = s
  s.fan(1.5)
  assert.ok(s.ceilingSteam < ceilingSteam && s.mist > mist)
  assert.ok(Math.abs(s.ceilingSteam + s.mist - ceilingSteam - mist) < 1e-6)
  const open = session({ vent: 0, aroma: 4, dose: 350 })
  Object.assign(open.s, structuredClone({ ...s }), { doorOpen: true })
  open.advance(9)
  advance(9)
  for (const key of ['air', 'vapour', 'scent', 'ceilingSteam', 'mist', 'steam'])
    assert.ok(open.s[key] < s[key], key)
  assert.ok(open.s.mist < s.mist * 0.12)
})
test('Tub fuel, bathing and creek cooling are independent of sauna combustion', () => {
  const { s, advance } = session()
  s.carried = 1
  assert.ok(!s.queueWood('tub'))
  s.tubOpen = true
  assert.ok(!s.lightTub())
  assert.ok(s.queueWood('tub'))
  advance(0.4)
  assert.ok(s.lightTub())
  s.tubOpen = false
  advance(50)
  assert.ok(s.tubWater > 32 && !s.lit && !s.fuel)
  s.outdoors = s.bathing = true
  advance(18)
  const warm = s.bodyHeat
  s.bathing = false
  s.swimming = true
  advance(10)
  // Two-node body: the skin crashes, the core lags (IDEAS.md A1/A2).
  assert.ok(s.bodyHeat < warm - 0.2)
  advance(20)
  assert.equal(s.tubLit, false)
})
test('Hazards are opt-in, recover and respect pause', () => {
  const { s, c, advance } = session({ vent: 0, draft: 1 })
  Object.assign(s, {
    hatchOpen: true,
    air: 91,
    stones: 330,
    wall: 83,
    lit: true,
    fuel: 5,
  })
  advance(40)
  assert.equal(s.oxygen, 1)
  assert.equal(s.fire, 0)
  c.airRisk = c.fireRisk = true
  advance(42)
  assert.equal(s.fire, 1)
  assert.equal(s.oxygen, 0)
  assert.ok(!s.incapacitated)
  c.blackoutRisk = true
  advance(0.1)
  assert.ok(s.incapacitated)
  s.paused = true
  const left = s.blackout
  advance(8)
  assert.equal(s.blackout, left)
  s.paused = false
  advance(12)
  assert.ok(
    !s.incapacitated &&
      s.doorOpen &&
      !s.hatchOpen &&
      s.oxygen > 0.98 &&
      s.fire === 0,
  )
})
test('Timing, aim, ordered scenario goals and persisted preferences', () => {
  assert.ok(
    splitImpact(0.8, 0) > 20 &&
      splitImpact(0.08, 0) < 2 &&
      splitImpact(0.8, 0.19) === 0,
  )
  const c = readConfig({
    level: 42,
    scenario: -1,
    lampColor: 0x23ae99,
    lamps: 2.5,
    airRisk: true,
  })
  assert.deepEqual(
    [c.level, c.scenario, c.lampColor, c.lamps, c.airRisk],
    [0, 0, 0x23ae99, 2, true],
  )
  const s = new Sauna()
  s.scenario = 1
  s.record('bathe')
  assert.equal(s.progress, 0)
  for (const e of ['split', 'load', 'ignite', 'steam', 'dive', 'bathe'])
    s.record(e)
  assert.equal(s.progress, 5)
  s.tubWater = 35
  s.record('bathe')
  assert.equal(s.goal, undefined)
})
test('Rapid feeds reserve only carried pieces, stop at capacity and pause mid-flight', () => {
  for (const dest of ['tub', 'sauna']) {
    const { s, c, advance } = session()
    const fuel = dest === 'tub' ? 'tubFuel' : 'fuel'
    assert.equal(s.takeWood(c), true)
    assert.equal(s.returnWood(), 1)
    for (let i = 0; i < 4; i++) assert.ok(s.takeWood(c))
    assert.ok(!s.takeWood(c))
    assert.ok(!s.queueWood(dest))
    s.hatchOpen = s.tubOpen = true
    if (dest === 'sauna') s.fuel = 2
    for (let i = 0; i < 3; i++) assert.ok(s.queueWood(dest))
    assert.ok(!s.queueWood(dest))
    assert.equal(s.queued, 2)
    s.paused = true
    advance(2)
    assert.equal(s.queued, 2)
    s.paused = false
    advance(1.2)
    assert.equal(s[fuel], dest === 'tub' ? 3 : 5)
    assert.equal(s.carried, 1)
    assert.equal(s.transfer, '')
    assert.equal(s.returnWood(), 1)
  }
})
test('Realistic sessions conserve wood and snow and cannot bypass preparation', () => {
  const { s, c, advance } = session({ realistic: true })
  s.start(c)
  assert.ok(!s.water && !s.takeWood(c))
  s.act('wood', c)
  s.act('refill', c)
  advance(1.5)
  assert.ok(!s.fuel && !s.water)
  s.carried = 2
  s.returnWood()
  assert.ok(s.takeWood(c))
  s.act('wood', c)
  assert.equal(s.rack, 0)
  assert.ok(s.collect(c))
  advance(2)
  assert.equal(s.snow, 1000)
  s.act('light', c)
  advance(53)
  assert.equal(s.snow, 0)
  s.act('refill', c)
  advance(2)
  assert.equal(s.water, 1000)
  assert.equal(s.melted, 0)
})
test('Realistic cold, open fire and suffocation can end a run. Disabling fatalities prevents death.', () => {
  for (const cause of ['Exposure', 'Cabin fire', 'Suffocation']) {
    const { s, c, advance } = session({
      realistic: true,
      vent: 0,
      airRisk: true,
      fireRisk: true,
      blackoutRisk: true,
      fatalRisk: true,
    })
    if (cause === 'Exposure') {
      s.outdoors = true
      s.swimming = true
    } else
      Object.assign(s, {
        lit: true,
        air: 93,
        wall: 83,
        stones: 375,
        fuel: 4,
        hatchOpen: cause === 'Cabin fire',
      })
    // Cold strain is slow but real: Exposure after ~2.5 min in ice water.
    advance(cause === 'Exposure' ? 240 : 55)
    assert.equal(s.death, cause)
    assert.ok(s.paused)
    s.start(c)
    assert.ok(!s.death && !s.cold && !s.paused)
    c.fatalRisk = false
    s.outdoors = true
    s.swimming = true
    advance(40)
    assert.equal(s.death, '')
    s.swimming = false
    s.bathing = true
    s.tubWater = 44
    advance(13)
    assert.ok(s.cold < 0.8)
  }
})
test('Quick door pass-through releases only a modest steam puff and config validates speaker & match options', () => {
  const { s, c, advance } = session({
    speaker: true,
    speakerColor: 2,
    compactPlayer: true,
    requireMatches: true,
  })
  assert.equal(c.speaker, true)
  assert.equal(c.speakerColor, 2)
  assert.equal(c.compactPlayer, true)
  assert.equal(c.requireMatches, true)
  assert.equal(readConfig({ speakerColor: 99 }).speakerColor, 0)

  s.ceilingSteam = 3
  s.mist = 1
  s.air = 85
  s.quickDoorVent(c)
  assert.ok(s.ceilingSteam > 2.3 && s.ceilingSteam < 2.9)
  assert.ok(s.mist > 0.7 && s.mist < 0.95)
  assert.ok(s.doorPuff > 0.5)
  advance(1)
  assert.equal(s.doorPuff, 0)
})
test('Beer drinking accumulates alcohol gradually by ABV and cold water sobers up faster', () => {
  const { s, advance } = session()
  assert.equal(s.alcohol, 0)
  assert.equal(s.alcoholStage, '')
  // One full 5.2% lager gives a mild relaxed/warm buzz, not overwhelming.
  s.drinkBeer(1, 5.2)
  assert.ok(s.alcohol > 0.2 && s.alcohol < 0.3, `expected mild buzz, got ${s.alcohol}`)
  // Second 7% strong beer pushes into tipsy range.
  s.drinkBeer(1, 7.0)
  assert.ok(s.alcohol > 0.5 && s.alcohol < 0.65, `expected tipsy, got ${s.alcohol}`)
  assert.equal(s.alcoholStage, 'Tipsy')
  const beforeSwim = s.alcohol
  s.swimming = true
  advance(15)
  assert.ok(s.alcohol < beforeSwim - 0.15, 'cold lake swimming sobers up faster')
})
