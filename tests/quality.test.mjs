import test from 'node:test'
import assert from 'node:assert/strict'
import { AdaptiveQuality, graphicsPreset } from '../src/quality.ts'
import { readConfig } from '../src/model.ts'

test('auto quality upgrades sustained fast frames and backs off after a slow window', () => {
  const meter = new AdaptiveQuality()
  let profile = graphicsPreset(1)
  function play(fps, seconds) {
    for (let i = 0; i < fps * seconds; i++) {
      const tier = meter.sample(1 / fps, profile.quality, profile.renderScale)
      if (tier !== undefined) profile = graphicsPreset(tier)
    }
  }
  play(60, 4)
  assert.equal(profile.quality, 1)
  play(60, 3)
  assert.deepEqual(profile, graphicsPreset(2))
  play(22, 3)
  assert.deepEqual(profile, graphicsPreset(1))
  play(60, 10)
  assert.equal(profile.quality, 1, 'no immediate retry after an expensive upgrade')
  play(20, 7)
  assert.deepEqual(profile, graphicsPreset(-1))
  play(60, 55)
  assert.equal(profile.steamQuality, 2)
  assert.equal(profile.outsideQuality, 2)
})

test('a fresh game adapts, persisted overrides stay manual, an explicit off stays off', () => {
  assert.equal(readConfig({}).autoQuality, true)
  assert.equal(readConfig({quality: 2}).autoQuality, false)
  const c = readConfig({steamQuality: 0, renderScale: .7, aromaFx: 0})
  assert.equal(c.autoQuality, false)
  assert.equal(c.renderScale, .7)
  assert.equal(c.steamQuality, 0)
  assert.equal(readConfig({...c, autoQuality:true}).aromaFx, 0)
})
