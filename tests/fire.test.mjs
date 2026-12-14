import test from 'node:test'
import assert from 'node:assert/strict'
import { Sauna, readConfig, dimensions } from '../src/model.ts'
import { FireField } from '../src/firefield.ts'

test('FireField: ignite lights wood, builds char & ember heat, and reports hotspots + light centroid', () => {
  const c = readConfig({ fireRisk: true, fireSpread: true })
  const s = new Sauna()
  s.start(c)
  const ff = new FireField(42)
  const { sx, sz } = dimensions(c)

  const lit = ff.ignite(sx, sz - 0.85, 0.35, 0.85, c)
  assert.ok(lit > 0, 'should ignite indoor wood cells')
  assert.ok(ff.stats.active, 'fire stats should report active fire')
  assert.ok(ff.stats.lightPower > 0, 'active fire should drive dynamic light power')

  const cell = ff.at(sx, sz - 0.85)
  assert.ok(cell.fire > 0.5)
  assert.ok(cell.char > 0.1)
  assert.ok(cell.heat > 0.5)

  const spots = ff.hotspots(c, 8)
  assert.ok(spots.length >= 1, 'should report burning hotspots for particle flames')
})

test('FireField: open roaring firebox sparks and spreads fire across timber, increasing char', () => {
  const c = readConfig({ fireRisk: true, fireSpread: true })
  const s = new Sauna()
  s.start(c)
  Object.assign(s, { lit: true, fuel: 4, burn: 0.95, air: 85, stones: 210, hatchOpen: true })
  const ff = new FireField(1234)

  let sparked = false
  for (let i = 0; i < 120; i++) {
    const res = ff.step(0.1, c, s)
    if (res.sparked) sparked = true
  }
  assert.ok(sparked, 'open firebox sparks should ignite cabin timber')
  assert.ok(ff.stats.active, 'fire should be actively burning')
  const midIntensity = ff.stats.intensity
  const midChar = ff.stats.charred

  // Close hatch: existing fire still burns and chars until extinguished or burnt down
  s.hatchOpen = false
  for (let i = 0; i < 60; i++) ff.step(0.1, c, s)
  assert.ok(ff.stats.charred > midChar, 'char damage should continue growing while burning')
  assert.ok(midIntensity > 0)
})

test('FireField: extinguisher foam suppresses flames, quenches embers, blocks re-ignition and wipes clean', () => {
  const c = readConfig({ fireRisk: true, fireSpread: true })
  const s = new Sauna()
  s.start(c)
  const ff = new FireField(99)
  const { sx, sz } = dimensions(c)
  const tx = sx - 0.2
  const tz = sz - 0.9

  ff.ignite(tx, tz, 0.35, 0.9, c)
  assert.ok(ff.at(tx, tz).fire > 0.5)

  // Spray fire extinguisher foam
  for (let i = 0; i < 10; i++) {
    ff.extinguish(tx, tz, 0.55, 0.4, 'foam')
  }
  const after = ff.at(tx, tz)
  assert.ok(after.fire < 0.05, 'foam should extinguish active flames')
  assert.ok(after.heat < 0.15, 'foam should quench ember heat')
  assert.ok(after.foam > 0.5, 'foam blanket should remain on wood')

  // Foam blocks immediate re-ignition
  const relit = ff.ignite(tx, tz, 0.25, 0.7, c)
  assert.equal(relit, 0, 'thick foam blanket should block immediate re-ignition')

  // Towel scrubbing wipes away residual foam and lightens soot
  const beforeFoam = ff.at(tx, tz).foam
  const removed = ff.scrub(tx, tz, 0.3, 0.45)
  assert.ok(removed > 0)
  assert.ok(ff.at(tx, tz).foam < beforeFoam)
})

test('FireField: water ladle douses small fires without leaving white foam', () => {
  const c = readConfig({ fireRisk: true, fireSpread: true })
  const ff = new FireField(7)
  const { sx, sz } = dimensions(c)
  const tx = sx
  const tz = sz - 0.9

  ff.ignite(tx, tz, 0.25, 0.7, c)
  for (let i = 0; i < 8; i++) ff.extinguish(tx, tz, 0.35, 0.35, 'water')
  const after = ff.at(tx, tz)
  assert.ok(after.fire < 0.05)
  assert.equal(after.foam, 0)
})
