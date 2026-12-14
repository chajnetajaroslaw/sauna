import test from 'node:test'
import assert from 'node:assert/strict'
import {
  Sauna,
  defaults,
  readConfig,
  dimensions,
  MAX_BENCH_TOWELS,
} from '../src/model.ts'
import { PeeSystem } from '../src/pee.ts'
import { describe } from '../src/infusions.ts'

test('Drinking beer fills bladder when enabled and stays off when peeEnabled is false', () => {
  const c = readConfig({})
  assert.equal(c.peeEnabled, true)
  assert.equal(c.saunaCigarettes, false)

  const s = new Sauna()
  s.start(c)
  assert.equal(s.bladder, 0)
  s.drinkBeer(0.5, 5.2, c.peeEnabled)
  assert.equal(s.bladder, 1 / 6)
  s.drinkBeer(0.5, 5.2, c.peeEnabled)
  for (let i = 0; i < 600; i++) s.step(1 / 60, c)
  assert.equal(s.bladder, 1 / 3)
  s.drinkBeer(1, 7.0, c.peeEnabled)
  assert.equal(s.bladder, 2 / 3)
  s.drinkBeer(1, 7.0, c.peeEnabled)
  assert.equal(s.bladder, 1)
  assert.equal(s.bladderStage, 'Bursting!')

  // Disabled pee system prevents bladder accumulation and clears state on step.
  const disabled = readConfig({ peeEnabled: false, saunaCigarettes: true })
  assert.equal(disabled.peeEnabled, false)
  assert.equal(disabled.saunaCigarettes, true)
  const s2 = new Sauna()
  s2.start(disabled)
  s2.drinkBeer(1, 7.0, disabled.peeEnabled)
  assert.equal(s2.bladder, 0)
  s2.bladder = 0.8
  s2.step(0.1, disabled)
  assert.equal(s2.bladder, 0)
  assert.equal(s2.peeing, false)
})

test('Ballistic pee physics drains bladder, hits winter snow and grants relief', () => {
  const c = { ...defaults }
  const s = new Sauna()
  s.start(c)
  s.outdoors = true
  s.drinkBeer(1)
  s.drinkBeer(1)
  const pee = new PeeSystem()

  assert.equal(pee.setHeld(true, s), 'started')
  const eye = { x: 0, y: 1.44, z: -5.2 }
  const fwd = { x: 0, y: -0.35, z: -0.936 }
  let totalSnowHits = 0
  for (let i = 0; i < 180; i++) {
    const res = pee.step(1 / 60, c, s, eye, fwd, { x: 0.2, z: 0 }, 1)
    totalSnowHits += res.snowHits.length
  }
  assert.ok(s.bladder < 0.5, 'bladder should drain while peeing')
  assert.ok(totalSnowHits > 20, 'stream parcels should strike the snow')
  assert.equal(pee.lastSurface, 'snow')

  // Releasing key after a substantial pee grants relief once pressure drops.
  pee.setHeld(false, s)
  let relieved = false
  for (let i = 0; i < 60; i++) {
    const res = pee.step(1 / 60, c, s, eye, fwd, { x: 0, z: 0 }, 1)
    if (res.relieved) relieved = true
  }
  assert.ok(relieved, 'should trigger relief after emptying a good amount')
  assert.ok(s.peeRelief > 0)
})

test('Peeing on hot sauna oven stones creates thick fog and Steamed pee aroma', () => {
  const c = { ...defaults }
  const s = new Sauna()
  s.start(c)
  // Heat up the sauna stones first.
  s.act('wood', c)
  for (let i = 0; i < 75; i++) s.step(1 / 60, c)
  s.act('light', c)
  for (let i = 0; i < 55 * 60; i++) s.step(1 / 60, c)
  assert.ok(s.stones > 140)

  s.drinkBeer(1.4, 7.0, true)
  const { sx, sz } = dimensions(c)
  const eye = { x: sx - 0.95, y: 1.44, z: sz - 0.65 }
  const dx = sx - eye.x,
    dz = sz - eye.z
  const len = Math.hypot(dx, dz)
  const fwd = { x: (dx / len) * 0.96, y: 0.12, z: (dz / len) * 0.96 }
  const stonesBefore = s.stones
  const pee = new PeeSystem()
  pee.setHeld(true, s)

  let hitStones = false
  for (let i = 0; i < 140; i++) {
    const res = pee.step(1 / 60, c, s, eye, fwd, { x: 0, z: 0 }, 0)
    if (res.hitStonesNow) hitStones = true
  }
  assert.ok(hitStones, 'ballistic arc should land on the sauna oven stones')
  assert.ok(s.stones < stonesBefore - 2, 'hot stones should cool as pee boils')
  assert.ok(s.ceilingSteam > 0.3 && s.mist > 0.2, 'peeing on hot stones generates sauna fog')
  assert.ok((s.aromas.pee || 0) > 0.3, 'peeing on hot stones builds pee aroma')
  assert.match(describe(s.aromas), /Steamed pee/)
  assert.ok(pee.wisps.some((w) => w.yellow), 'spawns yellowish steam wisps')
})

test('Peeing into the sauna bucket contaminates bucket water for future pours', () => {
  const c = { ...defaults }
  const s = new Sauna()
  s.start(c)
  s.stones = 165
  s.water = 1000
  s.peeInBucket(0.6)
  assert.ok(s.water > 1000)
  assert.ok((s.bucketMix.pee || 0) > 1)
  s.act('pour', c)
  for (let i = 0; i < 120; i++) s.step(1 / 60, c)
  assert.ok((s.aromas.pee || 0) > 0.1)
  assert.match(describe(s.aromas), /Steamed pee/)
})

test('Peeing on the snow bucket creates pee-infused snowballs or warm pee-infused water', () => {
  const c = { ...defaults }
  const s = new Sauna()
  s.start(c)
  s.stones = 220

  // 1. Snow bucket with snow on the floor -> peeing soaks the snow for yellow snowballs.
  Object.assign(s.pot, { location: 'floor', snow: 300, water: 0, mix: {} })
  const { snowFloor } = dimensions(c)
  s.bladder = 1
  const pee = new PeeSystem()
  pee.setHeld(true, s)
  const eye = { x: snowFloor.x, y: 1.35, z: snowFloor.z - 0.55 }
  const fwd = { x: 0, y: -0.78, z: 0.625 }
  let hitSnowPot = false
  for (let i = 0; i < 120; i++) {
    const res = pee.step(1 / 60, c, s, eye, fwd, { x: 0, z: 0 }, 0)
    if (res.hitSnowPotNow) hitSnowPot = true
  }
  assert.ok(hitSnowPot, 'pee stream should hit the snow bucket on the cabin floor')
  assert.ok((s.pot.mix.pee || 0) > 0.2, 'snow bucket should accumulate pee infusion')
  assert.equal(s.pot.water, 0, 'snow remains packable without locking out snowballs')

  assert.equal(s.pot.pack(), true, 'can pack a pee-infused snowball')
  assert.ok((s.pot.heldBall?.mix.pee || 0) > 0.1, 'snowball inherits pee infusion')
  assert.equal(s.pot.placeBall(), 0)
  for (let i = 0; i < 360; i++) s.step(1 / 60, c)
  assert.ok((s.aromas.pee || 0) > 0.05, 'melting pee snowball releases pee aroma')

  // 2. Empty snow bucket -> peeing creates warm pee-infused water that pours into the wooden bucket.
  const s2 = new Sauna()
  s2.start(c)
  s2.water = 0
  s2.pot.location = 'floor'
  assert.equal(s2.peeInSnowPot(0.8), true)
  assert.ok(s2.pot.water > 50, 'peeing in empty snow bucket fills it with liquid')
  assert.ok(s2.pot.temp > 30, 'pee water is body-warm')
  assert.ok((s2.pot.mix.pee || 0) > 1)
  const poured = s2.pourPotToBucket()
  assert.ok(poured > 50)
  assert.ok((s2.bucketMix.pee || 0) > 1, 'pouring transfers pee infusion to wooden water bucket')
})

test('Multiple bench towels stay placed up to MAX_BENCH_TOWELS and smartly reposition oldest', () => {
  const s = new Sauna()
  assert.equal(MAX_BENCH_TOWELS, 6)
  assert.deepEqual(s.towelSeats, [])

  for (let i = 0; i < MAX_BENCH_TOWELS; i++) {
    assert.equal(s.placeTowel(i), 'placed')
  }
  assert.equal(s.towelSeats.length, MAX_BENCH_TOWELS)
  assert.equal(s.hasTowel(0), true)
  assert.equal(s.hasTowel(5), true)

  // Re-placing on an existing seat refreshes recency without duplicating or evicting.
  assert.equal(s.placeTowel(0), 'exists')
  assert.equal(s.towelSeats.length, MAX_BENCH_TOWELS)
  assert.equal(s.towelSeats[0], 1, 'seat 1 is now the oldest towel')
  assert.equal(s.towelSeats[s.towelSeats.length - 1], 0)

  // Placing a new seat beyond MAX_BENCH_TOWELS repositions the oldest towel (seat 1).
  assert.equal(s.placeTowel(7), 'moved')
  assert.equal(s.towelSeats.length, MAX_BENCH_TOWELS)
  assert.equal(s.hasTowel(1), false, 'oldest towel moved off seat 1')
  assert.equal(s.hasTowel(7), true)
  assert.equal(s.towelSeat, 7)

  // Lifting an individual towel removes only that seat.
  assert.equal(s.removeTowel(3), true)
  assert.equal(s.hasTowel(3), false)
  assert.equal(s.towelSeats.length, MAX_BENCH_TOWELS - 1)
})

test('Jumping into cold water immediately drops drunkness and sobers up faster while swimming', () => {
  const c = { ...defaults, season: 0 }
  const s = new Sauna()
  s.start(c)
  s.drinkBeer(1, 7.0, true)
  s.drinkBeer(1, 7.0, true)
  const before = s.alcohol
  assert.ok(before > 0.6)
  const drop = s.coldPlunge(c)
  assert.ok(drop > 0.25, 'cold winter plunge should drop alcohol immediately')
  assert.ok(s.alcohol < before - 0.25)

  // Swimming continues sobering up briskly.
  s.outdoors = true
  s.swimming = true
  const afterPlunge = s.alcohol
  for (let i = 0; i < 4 * 60; i++) s.step(1 / 60, c)
  assert.ok(s.alcohol < afterPlunge - 0.15)
})

test('Unzip workflow supports LMB stream and RMB power-push that reaches farther', () => {
  const c = { ...defaults }
  const s = new Sauna()
  s.start(c)
  s.outdoors = true
  s.drinkBeer(1.5, 7.0, true)

  const eye = { x: 0, y: 1.44, z: -5.2 }
  const fwd = { x: 0, y: -0.25, z: -0.968 }

  const measureRange = (boost) => {
    const pee = new PeeSystem()
    const sLocal = new Sauna()
    sLocal.start(c)
    sLocal.outdoors = true
    sLocal.bladder = 1
    assert.equal(pee.setUnzipped(true, sLocal), 'unzipped')
    pee.setHeld(true, sLocal)
    pee.setBoost(boost)
    let farthest = 0
    for (let i = 0; i < 120; i++) {
      const res = pee.step(1 / 60, c, sLocal, eye, fwd, { x: 0, z: 0 }, 1)
      for (const h of res.snowHits) {
        const d = Math.hypot(h.x - eye.x, h.z - eye.z)
        if (d > farthest) farthest = d
      }
    }
    return farthest
  }

  const normalDist = measureRange(false)
  const boostDist = measureRange(true)
  assert.ok(normalDist > 1.8, 'strong normal stream reaches well forward')
  assert.ok(
    boostDist > normalDist + 0.6,
    `RMB boost (${boostDist.toFixed(2)}m) should reach significantly farther than normal (${normalDist.toFixed(2)}m)`,
  )
})
