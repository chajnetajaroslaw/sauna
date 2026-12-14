import test from 'node:test'
import assert from 'node:assert/strict'
import { Sauna, defaults } from '../src/model.ts'
import { SickSystem } from '../src/sickness.ts'
import { analyzeAir, formatEta } from '../src/airanalyzer.ts'

test('analyzeAir reports fresh clean cabin air with calm predictions', () => {
  const c = { ...defaults }
  const s = new Sauna()
  s.start(c)
  const sick = new SickSystem()
  const snap = analyzeAir(c, s, sick, 1.55)

  assert.equal(snap.quality, 100)
  assert.equal(snap.grade, 'Fresh')
  assert.equal(snap.tone, 'good')
  assert.equal(snap.aromas.length, 0)
  assert.equal(snap.predictions.length, 4)
  assert.equal(snap.predictions.find((p) => p.id === 'nausea')?.value, 'Calm')
})

test('analyzeAir grades foul smoky air, computes half-lives and predicts vomit ETA', () => {
  const c = { ...defaults, sicknessMode: 2, airRisk: true, fireRisk: true, vent: 0 }
  const s = new Sauna()
  s.start(c)
  s.air = 88
  s.oxygen = 0.72
  s.aromas.pee = 1.2
  s.aromas.smoke = 0.9
  s.smoke = 0.85
  s.hatchOpen = true
  s.stones = 210
  s.lit = true
  s.burn = 0.95
  const sick = new SickSystem()
  sick.nausea = 0.35

  const snap = analyzeAir(c, s, sick, 1.5)
  assert.ok(snap.quality < 40, 'bad air drops AQI: ' + snap.quality)
  assert.equal(snap.tone, 'danger')
  assert.equal(snap.aromas.length, 2)
  assert.ok(snap.aromas[0].halfLifeSec > 10 && snap.aromas[0].halfLifeSec < 100)
  assert.ok(snap.sickness.netNauseaRate > 0, 'nausea is rising')
  assert.ok(snap.climate.oxygenRate < 0, 'oxygen is falling')

  const nauseaPred = snap.predictions.find((p) => p.id === 'nausea')
  assert.equal(nauseaPred?.label, 'Gagging')
  assert.match(nauseaPred?.detail ?? '', /vomit ~/)

  const firePred = snap.predictions.find((p) => p.id === 'fire')
  assert.equal(firePred?.label, 'Cabin fire')
  assert.equal(firePred?.tone, 'danger')
})

test('analyzeAir reflects smoke and bad-air immunities accurately', () => {
  const c = { ...defaults, sicknessMode: 2, immuneSmoke: true, immuneAir: false }
  const s = new Sauna()
  s.start(c)
  s.aromas.smoke = 1.1
  s.smoke = 0.9
  const sick = new SickSystem()

  const snap = analyzeAir(c, s, sick, 1.5)
  assert.equal(snap.aromas[0].id, 'smoke')
  assert.equal(snap.aromas[0].ignored, true)
  assert.equal(snap.sickness.riseRate, 0, 'smoke immunity zeros smoke sickness rise')
  assert.equal(formatEta(0.5), '<1 s')
  assert.equal(formatEta(125), '2m 5s')
})
