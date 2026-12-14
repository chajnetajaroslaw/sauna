import test from 'node:test'
import assert from 'node:assert/strict'
import { AirStroke } from '../src/airStroke.ts'
import { ScrubStroke } from '../src/scrub.ts'
import { StainField } from '../src/stainfield.ts'
import { Sauna } from '../src/model.ts'
import { BreathingGame, INHALE_DUR, HOLD_DUR, EXHALE_DUR } from '../src/breathing.ts'
import { impairmentChannels, channelsActive } from '../src/impairment.ts'

test('Held gestures keep moving air until release and settle without another push', () => {
  for (const kind of ['wave', 'spin']) {
    const air = new AirStroke()
    assert.ok(air.start(kind))
    let strokes = 0
    for (let i = 0; i < 180; i++) strokes += Number(air.step(1 / 60, true))
    assert.ok(strokes >= 4)
    air.release(kind)
    for (let i = 0; i < 90; i++) assert.equal(air.step(1 / 60, true), false)
    assert.equal(air.power, 0)
  }
})

test('Sweeping speeds up cleaning, preserves other surfaces and works at high FPS', () => {
  function run(fps, moving, seconds) {
    const field = new StainField()
    field.paint('vomit', 'indoor', 0, 0, 0.13, 1, 0.03)
    const stroke = new ScrubStroke()
    assert.equal(field.patch('indoor', 0, 0, 0.2, 0.79), 0)
    for (let i = 0; i < fps * seconds; i++) {
      const x = moving ? 0.055 * Math.sin((i / fps) * 24) : 0
      stroke.sweep(field, { where: 'indoor', x, z: 0, y: 0.03 }, 0, 1 / fps)
    }
    return field.total('indoor', 'vomit')
  }
  assert.equal(run(120, false, 0.4), run(30, false, 0.4))
  assert.ok(run(60, true, 0.4) < run(60, false, 0.4))
  assert.equal(run(144, false, 2), 0)
})

test('Drying is gradual on land and leaves shock alone', () => {
  const s = new Sauna()
  s.body.shock = 0.4
  s.wetSkin = s.body.wet = 1
  s.swimming = true
  s.towelDry(1)
  assert.equal(s.wetSkin, 1)
  s.swimming = false
  s.towelDry(1)
  assert.equal(s.wetSkin, 0.54)
  s.towelDry(2)
  assert.equal(s.body.wet, 0)
  assert.equal(s.body.shock, 0.4)
})

test('Displayed gates score all rounds, mint bonus scores once', () => {
  const b = new BreathingGame()
  b.start()
  for (let i = 0; i < 3; i++) {
    b.pressDown()
    b.step(INHALE_DUR * 0.82)
    b.pressUp()
    const [lo, hi] = b.snapshot().sweet
    b.step((HOLD_DUR * (lo + hi)) / 2)
    b.pressDown()
    assert.equal(b.lastGrade, 'perfect')
    b.step(EXHALE_DUR * 0.56)
    const score = b.score
    b.pressDown()
    b.pressDown()
    assert.equal(b.score, score + 75)
    b.step(EXHALE_DUR * 0.5)
  }
  assert.equal(b.phase, 'done')
  assert.equal(b.perfects, 6)
})

test('Cold water responds to comfort sliders and wetness', () => {
  const i = { impair: 0, heatOver: 0, skin: 10, shock: 0.6, t: 1, flash: 0, wet: 1 }
  const k = { fxTint: 1, fxBlur: 1, fxDoubleVision: 1, drunkVision: 1, motion: false }
  const ch = impairmentChannels(i, k)
  assert.ok(ch.thermal.frost > 0 && ch.thermal.droplets > 0)
  assert.equal(ch.thermal.motion, 0)
  assert.equal(impairmentChannels({ ...i, wet: 0 }, k).thermal.droplets, 0)
  assert.equal(channelsActive(impairmentChannels(i, { ...k, fxTint: 0 })), false)
})
