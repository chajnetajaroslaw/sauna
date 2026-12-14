import test from 'node:test'
import assert from 'node:assert/strict'
import { Smoking } from '../src/smoking.ts'
import { Sauna, defaults, readConfig } from '../src/model.ts'
import { describe } from '../src/infusions.ts'

function run(sm, seconds, dt = 1 / 60) {
  const events = []
  const steps = Math.round(seconds / dt)
  for (let i = 0; i < steps; i++) events.push(sm.step(dt))
  return events
}

test('Cigarette starts unlit, requires explicit lighting, then inhales & exhales smoke', () => {
  const sm = new Smoking()
  sm.pickup()
  run(sm, 0.35)
  assert.equal(sm.lit, false)
  // Cannot inhale or blow rings while unlit!
  sm.setInhale(true)
  run(sm, 0.5)
  assert.equal(sm.lung, 0)
  assert.equal(sm.blowRing(), false)
  sm.setInhale(false)

  // Now light with matches or a hot stove!
  assert.equal(sm.light(), true)
  const initEv = run(sm, 0.1)
  assert.ok(initEv.some((e) => e.lit))
  assert.ok(sm.lit)

  const burnBefore = sm.burn
  const ashBefore = sm.ash
  sm.setInhale(true)
  const inhaleEv = run(sm, 1.4)
  assert.ok(sm.lung > 0.6)
  assert.ok(sm.cherry > 0.8)
  assert.ok(sm.burn > burnBefore + 0.06)
  assert.ok(sm.ash > ashBefore + 0.15)
  assert.ok(inhaleEv.some((e) => e.crackle > 0))

  sm.setInhale(false)
  assert.equal(sm.inhaling, false)
  // Smoke stays held in lungs until exhaled.
  const heldLung = sm.lung
  run(sm, 0.4)
  assert.ok(Math.abs(sm.lung - heldLung) < 0.01)

  sm.setExhale(true)
  const exhaleEv = run(sm, 1.5)
  sm.setExhale(false)
  assert.ok(exhaleEv.some((e) => e.exhalePuff > 0))
  assert.ok(exhaleEv.some((e) => e.exhaleWhoosh))
  assert.ok(sm.lung < 0.1)
})

test('Holding smoke too long triggers a coughing fit and shakes loose ash', () => {
  const sm = new Smoking()
  sm.pickup()
  sm.light()
  run(sm, 0.1)

  sm.setInhale(true)
  run(sm, 1.5)
  sm.setInhale(false)
  assert.ok(sm.lung > 0.6)
  assert.ok(sm.ash > 0.25)

  const holdEv = run(sm, 4.2)
  assert.ok(holdEv.some((e) => e.coughStarted && e.coughReason === 'hold'))
  assert.ok(holdEv.some((e) => e.coughBurst))
  assert.ok(holdEv.some((e) => e.ashDrop > 0))
  assert.ok(sm.coughing > 0 || sm.lung < 0.5)
})

test('Smoke rings chain from one deep lungful and auto-puff when lungs are empty', () => {
  const sm = new Smoking()
  sm.pickup()
  sm.light()
  run(sm, 0.1)

  // Empty lungs: quick draw then pops a ring.
  assert.equal(sm.blowRing(), true)
  const autoEv = run(sm, 0.7)
  const first = autoEv.find((e) => e.ring)
  assert.ok(first?.ring)
  assert.equal(first.ring.combo, 1)

  // Deep inhale -> chain multiple O-rings!
  sm.setInhale(true)
  run(sm, 1.8)
  sm.setInhale(false)
  const rings = []
  for (let i = 0; i < 3; i++) {
    sm.blowRing()
    const ev = run(sm, 0.15)
    const r = ev.find((e) => e.ring)
    if (r) rings.push(r.ring)
  }
  assert.equal(rings.length, 3)
  assert.ok(rings[2].combo >= 3)
})

test('Ash flicking, burning down to the filter, and throw snap charging', () => {
  const sm = new Smoking()
  sm.pickup()
  sm.light()
  run(sm, 0.1)

  sm.setInhale(true)
  run(sm, 1.6)
  sm.setInhale(false)
  assert.ok(sm.ashReady)
  assert.equal(sm.flickAsh(), true)
  const flickEv = run(sm, 0.05)
  assert.ok(flickEv.some((e) => e.ashDrop > 0 && e.ashFlickSound))
  assert.ok(sm.ash < 0.05)

  // Charge and snap throw
  sm.startThrowCharge()
  run(sm, 0.45)
  assert.ok(sm.throwCharge > 0.5)
  const power = sm.releaseThrowCharge()
  assert.ok(power !== null && power > 0.5)

  // Burn down to filter
  const sm2 = new Smoking()
  sm2.pickup()
  sm2.light()
  run(sm2, 0.1)
  sm2.burn = 0.98
  sm2.setInhale(true)
  const endEv = run(sm2, 0.5)
  assert.ok(sm2.finished)
  assert.ok(endEv.some((e) => e.filterReached))

  // Trying to inhale on finished filter triggers filter cough.
  sm2.setInhale(true)
  const filterEv = run(sm2, 0.1)
  assert.ok(filterEv.some((e) => e.coughStarted && e.coughReason === 'filter'))
})

test('Smoking indoors builds sauna fog and adds Cigarette smoke aroma', () => {
  const c = { ...defaults }
  const s = new Sauna()
  s.start(c)
  s.outdoors = true
  s.addSmoke(1, c)
  assert.equal(s.mist, 0)
  assert.equal(s.aromas.smoke || 0, 0)

  s.outdoors = false
  s.addSmoke(1.2, c)
  assert.ok(s.ceilingSteam > 0.3)
  assert.ok(s.mist > 0.2)
  assert.ok(s.aromas.smoke > 0.3)
  assert.match(describe(s.aromas), /Cigarette smoke/)
})

test('cigaretteBrand defaults to Klubowe (0) and validates config values', () => {
  assert.equal(defaults.cigaretteBrand, 0)
  assert.equal(readConfig({}).cigaretteBrand, 0)
  assert.equal(readConfig({ cigaretteBrand: 1 }).cigaretteBrand, 1)
  assert.equal(readConfig({ cigaretteBrand: 99 }).cigaretteBrand, 0)
  assert.equal(readConfig({ cigaretteBrand: 'klubowe' }).cigaretteBrand, 0)
})
