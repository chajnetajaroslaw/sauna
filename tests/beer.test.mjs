import test from 'node:test'
import assert from 'node:assert/strict'
import { Sauna, defaults, readConfig, MAX_BEERS } from '../src/model.ts'
import { describe, ingredient } from '../src/infusions.ts'

const bottle = (n, extra = {}) => ({
  x: n,
  y: 0.97,
  z: -6,
  yaw: 0,
  opened: false,
  level: 1,
  outdoors: true,
  ...extra,
})

test('Placed beers keep up to MAX_BEERS bottles and evict the oldest first', () => {
  const s = new Sauna()
  s.start({ ...defaults })
  assert.equal(MAX_BEERS, 4)
  for (let i = 0; i < MAX_BEERS; i++)
    assert.equal(s.placeBeer(bottle(i)), 'placed')
  assert.equal(s.placedBeers.length, MAX_BEERS)
  // The 5th bottle clears the oldest one (x = 0) and keeps the order.
  assert.equal(s.placeBeer(bottle(4, { opened: true, level: 0.4 })), 'evicted')
  assert.deepEqual(
    s.placedBeers.map((b) => b.x),
    [1, 2, 3, 4],
  )
  const taken = s.takePlacedBeer(3)
  assert.equal(taken.opened, true)
  assert.equal(taken.level, 0.4)
  assert.equal(s.placedBeers.length, 3)
  assert.equal(s.takePlacedBeer(9), undefined)
  assert.equal(s.takePlacedBeer(-1), undefined)
  // Stored copies are independent of the caller's object.
  const src = bottle(7)
  s.placeBeer(src)
  src.level = 0
  assert.equal(s.placedBeers.at(-1).level, 1)
  s.clearBeers()
  assert.equal(s.placedBeers.length, 0)
})

test('Spilling beer on hot stones makes steam, cools them and builds Steamed beer aroma', () => {
  const c = { ...defaults }
  const s = new Sauna()
  s.start(c)
  s.stones = 175
  const before = { stones: s.stones, steam: s.ceilingSteam, mist: s.mist }
  const hot = s.spillBeerOnStones(0.2, c)
  assert.ok(hot > 0.5)
  assert.ok(s.stones < before.stones)
  assert.ok(s.ceilingSteam > before.steam)
  assert.ok(s.mist > before.mist)
  assert.ok((s.aromas.beer || 0) > 0.2)
  assert.equal(ingredient('beer')?.name, 'Steamed beer')
  assert.match(describe(s.aromas), /Steamed beer/)
})

test('Beer on cold stones only leaves a faint aroma and no steam', () => {
  const c = { ...defaults }
  const s = new Sauna()
  s.start(c)
  s.stones = 40
  const steam = s.ceilingSteam
  assert.equal(s.spillBeerOnStones(0.2, c), 0)
  assert.equal(s.ceilingSteam, steam)
  assert.ok((s.aromas.beer || 0) > 0)
  assert.ok((s.aromas.beer || 0) < 0.1)
})

test('Beer in the bucket mixes into the pour water; indoor spills add haze and aroma', () => {
  const c = { ...defaults }
  const s = new Sauna()
  s.start(c)
  s.water = 800
  s.spillBeerInBucket(0.3)
  assert.ok(s.water > 800)
  assert.ok((s.bucketMix.beer || 0) > 0.5)

  const mist = s.mist
  s.spillBeerIndoors(0.5, c)
  assert.ok(s.mist > mist)
  assert.ok((s.aromas.beer || 0) > 0.1)

  // Outdoors the boards stay dry of aroma.
  const out = new Sauna()
  out.start(c)
  out.outdoors = true
  out.spillBeerIndoors(0.5, c)
  assert.equal(out.aromas.beer || 0, 0)
})

test('Steamed beer in the air slowly raises drunkness indoors, never outdoors', () => {
  const c = { ...defaults, peeEnabled: false }
  const run = (outdoors, beerAir) => {
    const s = new Sauna()
    s.start(c)
    s.outdoors = outdoors
    s.aromas.beer = beerAir
    for (let i = 0; i < 120; i++) {
      s.outdoors = outdoors
      s.step(1 / 60, c)
    }
    return s.alcohol
  }
  const indoorBeer = run(false, 1.2)
  const indoorNone = run(false, 0)
  assert.ok(indoorBeer > indoorNone, 'beer steam indoors should intoxicate')
  assert.equal(run(true, 1.2), run(true, 0), 'no effect outside the cabin')
})

test('saunaBeer is off by default and only accepts booleans', () => {
  assert.equal(defaults.saunaBeer, false)
  assert.equal(readConfig({}).saunaBeer, false)
  assert.equal(readConfig({ saunaBeer: true }).saunaBeer, true)
  assert.equal(readConfig({ saunaBeer: 'yes' }).saunaBeer, false)
  assert.equal(readConfig({ saunaBeer: 1 }).saunaBeer, false)
})
