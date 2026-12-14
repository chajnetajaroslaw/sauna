import test from 'node:test'
import assert from 'node:assert/strict'
import { Sauna, readConfig } from '../src/model.ts'
import { VomitSystem } from '../src/vomit.ts'
import { StainField } from '../src/stainfield.ts'
import { Meal } from '../src/cooking.ts'
import { buildGuide, evaluateExit } from '../src/guide.ts'
import { BreathingGame, INHALE_DUR, HOLD_DUR, EXHALE_DUR } from '../src/breathing.ts'

test('Vomit stomach limit stops manual puking when empty and is toggleable', () => {
  const c = readConfig({ manualVomit: true, vomitStomachLimit: true })
  const s = new Sauna()
  s.start(c)
  const v = new VomitSystem(101)
  v.setManual(true, 0.85, 0)

  let emptied = false
  for (let i = 0; i < 400; i++) {
    const r = v.step(
      1 / 30,
      c,
      s,
      { x: 0, y: 1.5, z: 0 },
      { x: 0, y: -0.2, z: 1 },
      { x: 0, z: 0 },
      0,
    )
    if (r.emptied) {
      emptied = true
      break
    }
  }
  assert.ok(emptied, 'stomach should empty and stop manual puking')
  assert.equal(v.manual, false)
  assert.ok(s.stomachFill <= 0.02)

  // Turning off vomitStomachLimit allows continuous puking even on an empty stomach
  c.vomitStomachLimit = false
  v.setManual(true, 0.85, 0)
  for (let i = 0; i < 60; i++) {
    v.step(1 / 30, c, s, { x: 0, y: 1.5, z: 0 }, { x: 0, y: -0.2, z: 1 }, { x: 0, z: 0 }, 0)
  }
  assert.equal(v.manual, true, 'unlimited puke toggle should stay active')
})

test('Stomach refills passively over time and rapidly when eating food or drinking beer', () => {
  const c = readConfig({ hunger: false })
  const s = new Sauna()
  s.start(c)
  s.stomachFill = 0

  // Passive refill over 15 seconds (~20% recovered)
  for (let i = 0; i < 150; i++) s.step(0.1, c)
  assert.ok(s.stomachFill > 0.18 && s.stomachFill < 0.25)

  // Eating a steak bite boosts stomach immediately even with hunger disabled
  const beforeFood = s.stomachFill
  const steak = new Meal('steak')
  steak.heat = [1.2, 1.2]
  s.bite(steak, c)
  assert.ok(s.stomachFill >= beforeFood + 0.28)

  // Drinking beer boosts stomach immediately too
  s.stomachFill = 0.1
  s.drinkBeer(0.5, 5.5, true, false)
  assert.ok(s.stomachFill > 0.25)
})

test('StainField.clusters locates painted stains for Radar mode and clears after scrubbing', () => {
  const sf = new StainField()
  sf.paint('vomit', 'indoor', 0.4, -0.5, 0.2, 0.9, 0.03)
  sf.paint('blood', 'indoor', -1.1, 0.6, 0.2, 0.9, 0.03)
  const clusters = sf.clusters('indoor', 6)
  assert.ok(clusters.length >= 2, 'should find both stain clusters')
  assert.ok(clusters.some((cl) => cl.kind === 'vomit'))
  assert.ok(clusters.some((cl) => cl.kind === 'blood'))

  for (let i = 0; i < 12; i++) sf.scrub('indoor', 0.4, -0.5, 0.35, 0.45, 0.03)
  const after = sf.clusters('indoor', 6)
  assert.ok(!after.some((cl) => cl.kind === 'vomit'), 'scrubbed vomit cluster should disappear')
})

test('Procedure guide evaluates early exit timing (Can exit now / Exit soon / Exit immediately) and helper levels', () => {
  const c = readConfig({ guideLevel: 2, bodyModel: false })
  const s = new Sauna()
  s.start(c)
  s.step(0.05, c)
  const baseInp = {
    holding: '',
    towelSoil: 0,
    nausea: 0,
    gag: 0,
    fireActive: false,
    stainsCount: 0,
    breathingActive: false,
    radarOn: false,
  }

  s.bodyHeat = 0.62
  const canExit = evaluateExit(c, s, baseInp)
  assert.equal(canExit.level, 'can-exit')
  assert.match(canExit.badge, /Can exit now/i)

  s.bodyHeat = 0.83
  const exitSoon = evaluateExit(c, s, baseInp)
  assert.equal(exitSoon.level, 'exit-soon')

  s.bodyHeat = 0.95
  const exitNow = evaluateExit(c, s, baseInp)
  assert.equal(exitNow.level, 'exit-now')
  assert.equal(exitNow.urgent, true)

  // Emergency override for active cabin fire
  s.bodyHeat = 0.4
  const fireGuide = buildGuide(c, s, { ...baseInp, fireActive: true })
  assert.equal(fireGuide.urgent, true)
  assert.match(fireGuide.headline, /Fire Extinguisher/i)

  // Helper level 0 hides steps cleanly
  c.guideLevel = 0
  const offGuide = buildGuide(c, s, baseInp)
  assert.equal(offGuide.level, 0)
  assert.equal(offGuide.steps.length, 0)
})

test('BreathingGame QTE scores golden sweet-spot combos, gives physiological relief and completes', () => {
  const bg = new BreathingGame()
  bg.start('cold-shock', 2)
  assert.equal(bg.active, true)
  assert.equal(bg.phase, 'inhale')

  let totalShockRelief = 0
  let completed = null

  for (let r = 0; r < 2; r++) {
    // Hold inhale into sweet spot (~0.83 of INHALE_DUR)
    bg.pressDown()
    for (let i = 0; i < Math.round(INHALE_DUR * 0.83 * 30); i++) {
      const ev = bg.step(1 / 30)
      totalShockRelief += ev.relief.shock
    }
    bg.pressUp()
    const afterInhale = bg.step(1 / 30)
    assert.equal(afterInhale.grade, 'perfect')
    totalShockRelief += afterInhale.relief.shock
    assert.equal(bg.phase, 'hold')

    // Wait for orbiting spark to enter golden gate (~0.75 of HOLD_DUR) and tap!
    for (let i = 0; i < Math.round(HOLD_DUR * 0.75 * 30); i++) bg.step(1 / 30)
    bg.pressDown()
    bg.pressUp()
    const afterHold = bg.step(1 / 30)
    assert.equal(afterHold.grade, 'perfect')
    assert.equal(afterHold.exhaleStarted, true)
    totalShockRelief += afterHold.relief.shock
    assert.equal(bg.phase, 'exhale')

    // Let exhale finish
    for (let i = 0; i < Math.ceil((EXHALE_DUR + 0.15) * 30); i++) {
      const ev = bg.step(1 / 30)
      totalShockRelief += ev.relief.shock
      if (ev.completed) completed = ev.completed
    }
  }

  assert.ok(completed, '2-round breathing session should complete')
  assert.equal(completed.perfects, 4)
  assert.equal(completed.maxStreak, 4)
  assert.ok(totalShockRelief > 0.8, 'perfect breaths should grant strong cold-shock relief')
})

test('readConfig validates new feature toggles and guideLevel enum', () => {
  const def = readConfig({})
  assert.equal(def.vomitStomachLimit, true)
  assert.equal(def.radarEnabled, true)
  assert.equal(def.fireSpread, true)
  assert.equal(def.guideLevel, 1)
  assert.equal(def.breathingGame, true)

  assert.equal(readConfig({ guideLevel: 99 }).guideLevel, 1)
  assert.equal(readConfig({ guideLevel: 2, vomitStomachLimit: false }).guideLevel, 2)
  assert.equal(readConfig({ vomitStomachLimit: false }).vomitStomachLimit, false)
})

test('Guide shows scorched-oil tip when guideLevel > 0 and hides it when guideLevel is 0', () => {
  const c = readConfig({ guideLevel: 2 })
  const s = new Sauna()
  s.start(c)
  s.stones = 260
  s.time = 30
  s.lastScorchAt = 28
  const baseInp = {
    holding: '',
    nausea: 0,
    stainsCount: 0,
    firesCount: 0,
    towelSoil: 0,
    breathingActive: false,
  }
  const full = buildGuide(c, s, baseInp)
  assert.match(full.headline, /Oil scorched into tar/)
  assert.match(full.subtext, /220°C/)

  c.guideLevel = 0
  const off = buildGuide(c, s, baseInp)
  assert.equal(off.headline, '')
})
