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

test('Firebox hazard: moderate heat gives a multi-second grace window; hot open vents ignite quickly', () => {
  const cMod = readConfig({ fireRisk: true, fireSpread: true, draft: 0.68, vent: 0.25 })
  const sMod = new Sauna()
  sMod.start(cMod)
  Object.assign(sMod, { lit: true, fuel: 2.5, burn: 1.15, air: 82, stones: 210, hatchOpen: true })
  const ffMod = new FireField(101)

  // 2.5 s open at moderate sauna heat: warning flare builds, but NO instant fire!
  for (let i = 0; i < 25; i++) {
    sMod.step(0.1, cMod)
    ffMod.step(0.1, cMod, sMod)
  }
  assert.equal(sMod.fire, 0, 'moderate open firebox should not ignite within 2.5s')
  assert.equal(ffMod.stats.active, false, 'cedar floor should remain unlit during grace window')
  assert.ok(sMod.fireboxFlare > 0.2 && sMod.fireboxFlare < 0.9, 'flare pressure should visibly build')

  // Closing the door before ignition lets flare settle cleanly with zero fire
  sMod.hatchOpen = false
  for (let i = 0; i < 30; i++) {
    sMod.step(0.1, cMod)
    ffMod.step(0.1, cMod, sMod)
  }
  assert.equal(sMod.fire, 0)
  assert.equal(sMod.fireboxFlare, 0)

  // Overfired stove with wide-open air intake & cabin door cross-draft ignites quickly (~1.5s)
  const cHot = readConfig({ fireRisk: true, fireSpread: true, draft: 1, vent: 0.7 })
  const sHot = new Sauna()
  sHot.start(cHot)
  Object.assign(sHot, { lit: true, fuel: 3.5, burn: 1.5, air: 95, stones: 325, hatchOpen: true, doorOpen: true })
  const ffHot = new FireField(102)
  let sparkedAt = -1
  for (let i = 0; i < 35; i++) {
    sHot.step(0.1, cHot)
    const res = ffHot.step(0.1, cHot, sHot)
    if (res.sparked && sparkedAt < 0) sparkedAt = (i + 1) * 0.1
  }
  assert.ok(sparkedAt > 0 && sparkedAt <= 2.2, `overfired wide-open stove should spark quickly (got ${sparkedAt}s)`)
  assert.ok(sHot.fire > 0, 'cabin fire meter should climb once sparks spill')

  // Closing the stove air intake calms the draft and prevents ignition
  const cLow = readConfig({ fireRisk: true, fireSpread: true, draft: 0.05, vent: 0.1 })
  const sLow = new Sauna()
  sLow.start(cLow)
  Object.assign(sLow, { lit: true, fuel: 2.5, burn: 0.65, air: 85, stones: 280, hatchOpen: true })
  const ffLow = new FireField(103)
  for (let i = 0; i < 50; i++) {
    sLow.step(0.1, cLow)
    ffLow.step(0.1, cLow, sLow)
  }
  assert.equal(sLow.fire, 0, 'closed air intake should keep open firebox calm')
  assert.equal(ffLow.stats.active, false)
})

test('Quick-add log safely adds 1 log on a hot stove; loading logs one-by-one with door open can spark fire', () => {
  const c = readConfig({ fireRisk: true, fireSpread: true, draft: 0.8, vent: 0.25 })
  const s = new Sauna()
  s.start(c)
  Object.assign(s, { lit: true, fuel: 1.5, burn: 1.35, air: 88, stones: 290, hatchOpen: false })
  s.carried = 3
  const ff = new FireField(201)

  // Single quick-add opens, slides 1 log, and closes safely with zero cabin fire
  assert.equal(s.quickLoadSauna(c), true)
  assert.equal(s.hatchOpen, false)
  assert.equal(s.transfer, 'saunaQuick')
  assert.equal(s.carried, 2)
  assert.ok(s.fuel > 2.4)
  for (let i = 0; i < 15; i++) {
    s.step(0.1, c)
    ff.step(0.1, c, s)
  }
  assert.equal(s.transfer, '', 'quick-add animation should finish cleanly')
  assert.equal(s.fire, 0, 'a single quick-add log should never cause instant fire')
  assert.equal(ff.stats.active, false)

  // Contrast: opening the door on a hot stove and loading logs one-by-one stirs embers into fire
  const sOpen = new Sauna()
  sOpen.start(c)
  Object.assign(sOpen, { lit: true, fuel: 1, burn: 1.35, air: 88, stones: 260, hatchOpen: true })
  sOpen.carried = 3
  const ffOpen = new FireField(202)
  let sparked = false
  for (let log = 0; log < 3; log++) {
    assert.equal(sOpen.queueWood('sauna'), true)
    for (let i = 0; i < 8; i++) {
      sOpen.step(0.1, c)
      if (ffOpen.step(0.1, c, sOpen).sparked) sparked = true
    }
  }
  assert.ok(sparked, 'loading multiple logs one-by-one into a hot open firebox should spark the cedar')
  assert.ok(ffOpen.stats.active)
})

test('Fire intensity setting regulates grace window, spread speed, and unwanted overfired stove fires', () => {
  // Forgiving (0) < Normal (1) < Wild (2) flare rate
  const rates = [0, 1, 2].map((fireIntensity) => {
    const c = readConfig({ fireRisk: true, fireSpread: true, fireIntensity, draft: 0.7 })
    const s = new Sauna()
    s.start(c)
    Object.assign(s, { lit: true, fuel: 3, burn: 1.2, stones: 240, hatchOpen: true })
    return s.fireboxRiskRate(c)
  })
  assert.ok(rates[0] < rates[1] && rates[1] < rates[2], `expected monotonic rates: ${rates.join(', ')}`)

  // Invalid fireIntensity falls back to default (1)
  assert.equal(readConfig({ fireIntensity: 99 }).fireIntensity, 1)

  // Overfired stove (>= 335°C, high draft) causes an unwanted fire in Normal/Wild, never in Forgiving
  const cForgiving = readConfig({ fireRisk: true, fireSpread: true, fireIntensity: 0, draft: 1 })
  const sForgiving = new Sauna()
  sForgiving.start(cForgiving)
  Object.assign(sForgiving, { lit: true, fuel: 4, burn: 1.4, stones: 365, air: 95, hatchOpen: false })
  const ffForgiving = new FireField(301)
  for (let i = 0; i < 260; i++) {
    sForgiving.stones = 365
    sForgiving.step(0.1, cForgiving)
    ffForgiving.step(0.1, cForgiving, sForgiving)
  }
  assert.equal(ffForgiving.stats.active, false, 'Forgiving mode should not trigger unwanted overfired stove fires')

  const cNormal = readConfig({ fireRisk: true, fireSpread: true, fireIntensity: 1, draft: 1 })
  const sNormal = new Sauna()
  sNormal.start(cNormal)
  Object.assign(sNormal, { lit: true, fuel: 4, burn: 1.4, stones: 365, air: 95, hatchOpen: false })
  const ffNormal = new FireField(302)
  let overheated = false
  for (let i = 0; i < 280; i++) {
    sNormal.stones = 365
    sNormal.step(0.1, cNormal)
    if (ffNormal.step(0.1, cNormal, sNormal).overheated) overheated = true
  }
  assert.ok(overheated, 'Normal mode should allow unwanted fire when stove is severely overfired')
  assert.ok(ffNormal.stats.active)
})
