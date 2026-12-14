import test from 'node:test'
import assert from 'node:assert/strict'
import { Sauna, readConfig, defaults } from '../src/model.ts'
import {
  presets,
  presetKeys,
  matchPreset,
  applyPreset,
  applyExperience,
  matchExperience,
  rules,
} from '../src/difficulty.ts'

test('Migration: old Realistic keeps stored hazards; old Fun becomes Relaxed', () => {
  const real = readConfig({ realistic: true, fatalRisk: false })
  assert.equal(real.woodSupply, 2)
  assert.equal(real.waterSupply, 1)
  assert.equal(real.fatalRisk, false)
  assert.equal(real.difficulty, 4)
  assert.equal(real.realistic, true)
  const fresh = readConfig({})
  assert.equal(fresh.difficulty, 0)
  assert.equal(fresh.realistic, false)
  const s = new Sauna()
  s.start(fresh)
  assert.equal(s.rack, 0)
  assert.ok(s.takeWood(fresh), 'endless rack')
  // An old Fun save with a hazard on is Custom, and the hazard survives.
  const fun = readConfig({ realistic: false, airRisk: true, fatalRisk: true })
  assert.equal(fun.airRisk, true)
  assert.equal(fun.fatalRisk, false)
  assert.equal(fun.difficulty, 4)
  // A new save keeps its own values and never re-migrates.
  const saved = readConfig({ difficulty: 1, ...presets[1], hunger: true })
  assert.equal(saved.hunger, true)
  assert.equal(saved.woodSupply, 1)
})

test('matchPreset after applyPreset returns the preset; edits become Custom', () => {
  for (const p of [0, 1, 2, 3]) {
    const c = { ...defaults }
    applyPreset(c, p)
    assert.equal(matchPreset(c), p)
    assert.equal(c.difficulty, p)
  }
  const c = { ...defaults }
  applyPreset(c, 1)
  c.drunkSeverity = 0.3
  assert.equal(matchPreset(c), 4)
  // Presets never touch comfort sliders or the HUD level.
  const k = { ...defaults, fxBlur: 0.2, hudBody: 2 }
  applyPreset(k, 3)
  assert.equal(k.fxBlur, 0.2)
  assert.equal(k.hudBody, 2)
  assert.ok(!presetKeys.includes('fxBlur') && !presetKeys.includes('hudBody'))
  // Changing wood/water/hunger asks for a new session.
  assert.equal(applyPreset({ ...defaults }, 0).needsNewSession, false)
  assert.equal(applyPreset({ ...defaults }, 2).needsNewSession, true)
})

test('Presets write the shared chop and sickness keys', () => {
  assert.deepEqual(presets.map((p) => p.chopInjury), [0, 1, 1, 2])
  assert.deepEqual(presets.map((p) => p.chopDifficulty), [0, 1, 2, 2])
  assert.deepEqual(presets.map((p) => p.sicknessMode), [2, 2, 2, 2])
  assert.deepEqual(presets.map((p) => p.bodyRate), [0.8, 1, 1, 1.25])
})

test('Experience presets configure Pure Relax and Mad Sandbox cleanly', () => {
  const clean = { ...defaults }
  applyExperience(clean, 'clean')
  assert.equal(matchExperience(clean), 'clean')
  assert.equal(clean.peeEnabled, false)
  assert.equal(clean.manualVomit, false)
  assert.equal(clean.sicknessMode, 0)
  assert.equal(clean.immuneSmoke, true)
  assert.equal(clean.immuneAir, true)
  assert.equal(clean.fireRisk, false)
  assert.equal(clean.fatalRisk, false)

  const mad = { ...defaults }
  applyExperience(mad, 'sandbox')
  assert.equal(matchExperience(mad), 'sandbox')
  assert.equal(mad.woodSupply, 3)
  assert.equal(mad.requireMatches, true)
  assert.equal(rules(mad).prefilledRack, true)
  assert.equal(rules(mad).finiteWood, true)
  assert.equal(rules(mad).stockedRack, false)
  const madSauna = new Sauna()
  madSauna.start(mad)
  assert.equal(madSauna.rack, 23, 'Mad Sandbox starts with prefilled rack')
  assert.equal(madSauna.carryFromPile(mad), 0, 'Mad Sandbox requires chopping when rack depletes')
  assert.equal(mad.waterSupply, 0)
  assert.equal(mad.peeEnabled, true)
  assert.equal(mad.manualVomit, true)
  assert.equal(mad.sicknessMode, 2)
  assert.equal(mad.fireRisk, true)
  assert.equal(mad.airRisk, true)
  assert.equal(mad.blackoutRisk, true)
  assert.equal(mad.fatalRisk, true)
  assert.equal(mad.saunaBeer, true)
  assert.equal(mad.saunaCigarettes, true)
  assert.equal(mad.saunaGrate, false)

  const realExp = { ...defaults }
  applyExperience(realExp, 'realistic')
  assert.equal(matchExperience(realExp), 'realistic')
  assert.equal(realExp.woodSupply, 2)
  assert.equal(realExp.waterSupply, 1)
  assert.equal(realExp.hunger, true)
  assert.equal(realExp.requireMatches, true)
  assert.equal(realExp.fatalRisk, true)
  assert.equal(realExp.vomitStomachLimit, true)
  assert.equal(realExp.saunaBeer, false)

  const fun = { ...defaults, saunaGrate: true }
  applyExperience(fun, 'fun')
  assert.equal(matchExperience(fun), 'fun')
  assert.equal(fun.saunaGrate, false)

  const fromGrate = { ...defaults, saunaGrate: true }
  applyExperience(fromGrate, 'sandbox')
  assert.equal(fromGrate.saunaGrate, false)
})

test('Stocked rack: starts at 23, every log counts, restock from the woodpile', () => {
  const c = readConfig({ difficulty: 1, ...presets[1] })
  assert.ok(rules(c).stockedRack && rules(c).finiteWood)
  const s = new Sauna()
  s.start(c)
  assert.equal(s.rack, 23)
  for (let i = 0; i < 4; i++) assert.ok(s.takeWood(c))
  assert.equal(s.rack, 19)
  s.carried = 0
  s.rack = 0
  assert.equal(s.takeWood(c), false)
  assert.equal(s.act('wood', c), 'Rack empty · fetch logs from the woodpile')
  assert.equal(s.carryFromPile(c), 4)
  assert.equal(s.carried, 4)
  assert.equal(s.returnWood(), 4)
  assert.equal(s.rack, 4)
  // The pile only works in stocked mode.
  const free = readConfig({})
  assert.equal(new Sauna().carryFromPile(free), 0)
})

test('Validation clamps ranges and rejects bad enums', () => {
  const c = readConfig({
    difficulty: 9,
    woodSupply: 5,
    bodyRate: 2,
    drunkSeverity: 9,
    fxShake: -1,
    hudBody: 7,
    chopInjury: 3,
    sicknessMode: 'x',
  })
  assert.equal(c.difficulty, 0)
  assert.equal(c.woodSupply, 0)
  assert.equal(c.bodyRate, 1)
  assert.equal(c.drunkSeverity, 1.5)
  assert.equal(c.fxShake, 0)
  assert.equal(c.hudBody, 1)
  assert.equal(c.chopInjury, 0)
  assert.equal(c.sicknessMode, 2)
  assert.equal(rules(readConfig({ difficulty: 3, ...presets[3] })).timeScale, 6.25)
})
