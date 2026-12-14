import test from 'node:test'
import assert from 'node:assert/strict'
import { Sauna, defaults, readConfig } from '../src/model.ts'
import { fogParams } from '../src/infusions.ts'
import { SickSystem, SAFE_START } from '../src/sickness.ts'
import { applyLaunchParams } from '../src/url.ts'

const seeded = (seed = 19) => {
  const next = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (let i = 0; i < 8; i++) next()
  return next
}

test('fart system is toggleable via config and URL params', () => {
  const c = readConfig({})
  assert.equal(c.fartEnabled, true)

  const off = readConfig({ fartEnabled: false })
  const s = new Sauna()
  s.start(off)
  assert.equal(s.fart(off), 'disabled')
  assert.equal(s.aromas.fart || 0, 0)

  const fromUrl = readConfig({})
  applyLaunchParams(fromUrl, '?fart=0')
  assert.equal(fromUrl.fartEnabled, false)
  applyLaunchParams(fromUrl, '?fart=1')
  assert.equal(fromUrl.fartEnabled, true)
})

test('farting indoors adds foul aroma and tints volumetric fog subtly green', () => {
  const c = { ...defaults, fartEnabled: true }
  const s = new Sauna()
  s.start(c)

  assert.equal(s.fart(c), 'ok')
  assert.equal(s.fart(c), 'cooldown')
  assert.ok((s.aromas.fart || 0) > 0.2, 'adds fart aroma indoors')
  assert.ok(s.mist > 0.05, 'adds subtle haze for volumetric fog visibility')

  const fp = fogParams(s.aromas, s.scent)
  assert.ok(fp.tintAmt > 0.15 && fp.tintAmt < 0.7, 'subtle volumetric tint on a single fart')
  assert.ok(fp.tint[1] > fp.tint[0] && fp.tint[1] > fp.tint[2], 'volumetric fog shifts green')

  // Disabling fartEnabled clears indoor fart gas on step.
  c.fartEnabled = false
  s.step(0.1, c)
  assert.equal(s.aromas.fart || 0, 0)
})

test('repeated farts in a closed sauna cause coughing and vomiting; outdoors does not', () => {
  const c = { ...defaults, fartEnabled: true, sicknessMode: 2, vent: 0 }
  const s = new Sauna()
  s.start(c)
  const sick = new SickSystem(seeded())
  sick.clock = SAFE_START + 5

  let coughed = false
  let vomited = false
  for (let i = 0; i < 6; i++) {
    s.fartCd = 0
    assert.equal(s.fart(c), 'ok')
  }
  assert.ok((s.aromas.fart || 0) > 1.2, 'heavy fart cloud accumulates')
  for (let t = 0; t < 30; t += 0.1) {
    const ev = sick.step(0.1, c, s, { headY: 1.4, outdoors: false })
    if (ev.coughBark) coughed = true
    if (ev.vomit) vomited = true
  }
  assert.ok(coughed, 'heavy fart gas triggers coughing')
  assert.ok(vomited, 'heavy fart gas triggers vomiting')

  // Farting outdoors leaves cabin aromas untouched.
  const out = new Sauna()
  out.start(c)
  out.outdoors = true
  assert.equal(out.fart(c), 'ok')
  assert.equal(out.aromas.fart || 0, 0)
})
