import test from 'node:test'
import assert from 'node:assert/strict'
import { Sauna, readConfig, defaults } from '../src/model.ts'
import {
  impairmentOf,
  impairmentChannels,
  channelsActive,
  newLookSpring,
  stepLookSpring,
  stumbleRate,
} from '../src/impairment.ts'
import { newBody, stepBody, defaultTraits } from '../src/body.ts'

const comfort = { drunkVision: 1, fxBlur: 1, fxDoubleVision: 1, fxTint: 1 }

test('Delayed absorption: one bottle is mild at +2 s and kicks in by +90 s', () => {
  const c = { ...defaults }
  const s = new Sauna()
  s.start(c)
  s.drinkBeer(1, 5.5, false, c.absorptionDelay)
  const at = (secs) => {
    for (let i = 0; i < secs * 60; i++) s.step(1 / 60, c)
    return s.alcohol
  }
  assert.ok(at(2) < 0.1)
  assert.ok(at(88) > 0.2)
  assert.ok(s.stomach < 0.03)
  // absorptionDelay off: instant, as before.
  const t = new Sauna()
  t.start(c)
  t.drinkBeer(1, 5.5, false, false)
  assert.ok(t.alcohol > 0.25)
})

test('Impairment is 0 sober, monotonic in alcohol, reduced by clarity, 0 when severity is 0', () => {
  assert.equal(impairmentOf(0, 1, 0), 0)
  let prev = -1
  for (let a = 0; a <= 1; a += 0.05) {
    const v = impairmentOf(a, 1, 0)
    assert.ok(v >= prev)
    prev = v
  }
  assert.ok(impairmentOf(0.7, 1, 1) < impairmentOf(0.7, 1, 0))
  assert.equal(impairmentOf(0.9, 0, 0), 0)
  const s = new Sauna()
  s.alcohol = 0.7
  const c = { ...defaults, drunkSeverity: 0 }
  s.step(1 / 60, c)
  assert.equal(s.impair, 0)
  assert.equal(s.impairControl, 0)
})

test('plungeSobers off: the plunge leaves alcohol and only adds clarity', () => {
  const c = { ...defaults, plungeSobers: false, season: 0 }
  const s = new Sauna()
  s.start(c)
  s.drinkBeer(1, 7, false)
  const before = s.alcohol
  assert.equal(s.coldPlunge(c), 0)
  assert.equal(s.alcohol, before)
  assert.ok(s.clarity > 0)
  // Swimming no longer burns alcohol fast either.
  s.outdoors = s.swimming = true
  for (let i = 0; i < 4 * 60; i++) s.step(1 / 60, c)
  assert.ok(s.alcohol > before - 0.02)
})

test('Screen channels are finite and in range for every alcohol and core', () => {
  for (let a = 0; a <= 1.0001; a += 0.1)
    for (let core = 35; core <= 41; core += 0.5)
      for (const t of [0, 1.3, 77.7]) {
        const impair = impairmentOf(a, 1.5, 0)
        const ch = impairmentChannels(
          { impair, t, heatOver: Math.max(0, (core - 38.7) / 1.1), skin: core - 25, shock: 1, flash: 1 },
          comfort,
        )
        for (const v of [ch.blur, ch.doubleVision, ch.ghost, ch.chroma, ch.vignette, ch.saturation, ch.brightness, ...ch.tint])
          assert.ok(Number.isFinite(v))
        assert.ok(ch.blur >= 0 && ch.blur <= 2.5)
        assert.ok(ch.doubleVision >= 0 && ch.doubleVision <= 0.006)
        assert.ok(ch.ghost >= 0 && ch.ghost <= 0.35)
        assert.ok(ch.chroma >= 0 && ch.chroma <= 0.003)
        assert.ok(ch.vignette >= 0 && ch.vignette <= 0.6)
        assert.ok(ch.tint.every((v) => v >= 0 && v <= 1))
      }
  const sober = impairmentChannels({ impair: 0, t: 3, heatOver: 0, skin: 33, shock: 0, flash: 0 }, comfort)
  assert.equal(channelsActive(sober), false)
  const off = impairmentChannels(
    { impair: 1, t: 3, heatOver: 0, skin: 33, shock: 0, flash: 0 },
    { drunkVision: 1, fxBlur: 0, fxDoubleVision: 0, fxTint: 0 },
  )
  assert.equal(off.blur + off.doubleVision + off.ghost + off.chroma + off.vignette + off.tint[3], 0)
})

test('Look lag spring converges, overshoots when drunk, and stumbles scale with impairment', () => {
  const sp = newLookSpring()
  sp.ex = 0.3
  let moved = 0,
    peak = 0
  for (let i = 0; i < 120; i++) {
    moved += stepLookSpring(sp, 0.9, 1 / 60).dx
    peak = Math.max(peak, moved)
  }
  assert.ok(Math.abs(moved - 0.3) < 1e-3)
  assert.ok(peak > 0.3, 'underdamped overshoot')
  assert.equal(stumbleRate(0, true), 0)
  assert.ok(stumbleRate(1, true) > stumbleRate(1, false))
})

test('Drunk body: warmer feel, lower limit; the cold beer is a heat sink', () => {
  const sober = newBody(),
    drunk = newBody()
  const e = { kind: 'air', temp: 90, radiant: 98, vapour: 7, hc: 4.5, insulation: 0, metabolic: 60 }
  for (let i = 0; i < 60 * 60; i++) {
    stepBody(sober, e, defaultTraits(), 1 / 60)
    stepBody(drunk, e, { ...defaultTraits(), alcohol: 0.6 }, 1 / 60)
  }
  assert.ok(drunk.warmth > sober.warmth)
  const s = new Sauna()
  const c = readConfig({})
  s.start(c)
  const core = s.body.core
  s.drinkBeer(1, 5.5, false, true)
  assert.ok(Math.abs(s.body.core - (core - 0.27)) < 1e-9)
})
