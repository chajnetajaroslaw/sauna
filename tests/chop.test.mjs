import test from 'node:test'
import assert from 'node:assert/strict'
import {
  makeBillet,
  seeded,
  strikeScore,
  resolveStrike,
  powerScore,
  bandFor,
  BANDS,
  ERR_MAX,
  aimSway,
  placeStability,
  rollInjury,
  injuryChance,
  Wiggle,
  impairOf,
  chargeAt,
  splitNeed,
  splitPiece,
  fuelValue,
} from '../src/chopping.ts'
import { Sauna, defaults, readConfig, splitImpact, gradeBurn } from '../src/model.ts'

const birch = () => ({ ...makeBillet(seeded(1), 0), sweet: { x: 0, z: 0 }, crackAngle: 0 })
const oak = () => ({
  ...makeBillet(seeded(2), 2),
  hard: 1.45,
  knots: 3,
  moisture: 0.7,
  grain: 0.5,
  sweet: { x: 0, z: 0 },
  crackAngle: 0,
  radius: 0.15,
})

test('strikeScore: monotonic power inside the band, zero past errMax, along-grain forgiven', () => {
  const [lo, hi] = BANDS[1]
  const mid = (lo + hi) / 2
  let prev = -1
  for (let ch = lo; ch <= mid; ch += 0.01) {
    const q = strikeScore(ch, 0, 0, null, 1)
    assert.ok(q >= prev - 1e-9)
    prev = q
  }
  assert.ok(strikeScore(mid, 0, ERR_MAX[1] * 1.01, null, 1) < 1e-9)
  assert.ok(strikeScore(mid, 0.04, 0, null, 1) > strikeScore(mid, 0, 0.04, null, 1))
  assert.ok(powerScore(0.3, BANDS[1]) < powerScore(mid, BANDS[1]))
  assert.ok(powerScore(1.2, BANDS[1]) < powerScore(mid, BANDS[1]))
})

test('resolveStrike table: Casual forgiving, Master knotty oak punishing, deterministic', () => {
  for (let i = 0; i < 200; i++) {
    const r = resolveStrike({ charge: 0.8, aimX: 0.05, aimZ: 0, billet: makeBillet(seeded(i), 0), difficulty: 0, rng: seeded(i) })
    assert.ok(['clean', 'perfect'].includes(r.outcome), r.outcome)
  }
  const m = resolveStrike({ charge: 0.8, aimX: 0, aimZ: 0.05, billet: oak(), difficulty: 2, rng: seeded(3) })
  assert.ok(['stuck', 'glance'].includes(m.outcome), m.outcome)
  const a = resolveStrike({ charge: 0.81, aimX: 0.01, aimZ: 0.01, billet: birch(), difficulty: 1, rng: seeded(9) })
  const b = resolveStrike({ charge: 0.81, aimX: 0.01, aimZ: 0.01, billet: birch(), difficulty: 1, rng: seeded(9) })
  assert.deepEqual(a, b)
  assert.equal(resolveStrike({ charge: 0.8, aimX: 0.4, aimZ: 0, billet: birch(), difficulty: 1 }).outcome, 'miss')
})

test('alcohol: narrower band, weaker power, more sway, worse placement, more injury', () => {
  const [lo, hi] = bandFor(1, 0, 0),
    [dlo, dhi] = bandFor(1, 0, 1)
  assert.ok(dhi - dlo < (hi - lo) * 0.6)
  const sober = resolveStrike({ charge: 0.81, aimX: 0, aimZ: 0, billet: birch(), difficulty: 1, rng: seeded(4) })
  const drunk = resolveStrike({ charge: 0.81, aimX: 0, aimZ: 0, billet: birch(), difficulty: 1, impair: 1, rng: seeded(4) })
  assert.ok(drunk.power < sober.power)
  assert.ok(aimSway(0, 0, 1, 0).amp > aimSway(0, 0, 0, 0).amp * 4)
  assert.ok(placeStability(0.05, { grain: 1 }, 1, 0, 1).stability < placeStability(0.05, { grain: 1 }, 1, 0, 0).stability)
  const base = { outcome: 'glance', dist: 0.7, fatigue: 0, mode: 1, difficulty: 1 }
  assert.ok(injuryChance({ ...base, impair: 1 }) > injuryChance({ ...base, impair: 0 }) * 1.8)
  assert.equal(impairOf({ alcohol: 0.15 }), 0)
  assert.equal(impairOf({ alcohol: 1 }), 1)
  assert.equal(impairOf({ alcohol: 1, impair: 0.3 }), 0.3)
})

test('injury: off never wounds, Cuts never deep, stance matters', () => {
  const rng = seeded(11)
  const outcomes = ['perfect', 'clean', 'ragged', 'stuck', 'glance', 'miss']
  for (let i = 0; i < 10000; i++) {
    const w = rollInjury({
      outcome: outcomes[i % 6], dist: rng(), fatigue: rng(), impair: rng(), mode: 0, difficulty: 2,
      q: 0, need: 1, power: 1, rng,
    })
    assert.equal(w.wounded, false)
  }
  for (let i = 0; i < 10000; i++) {
    const w = rollInjury({
      outcome: 'glance', dist: 0.5, fatigue: 1, impair: 1, mode: 1, difficulty: 2, q: 0, need: 1, power: 1.2, rng,
    })
    assert.notEqual(w.kind, 'deep')
  }
  assert.equal(injuryChance({ outcome: 'glance', dist: 2, fatigue: 1, impair: 1, mode: 2, difficulty: 0 }), 0)
  assert.ok(injuryChance({ outcome: 'glance', dist: 1.0, fatigue: 0, impair: 0, mode: 1, difficulty: 1 }) < 0.02)
  assert.ok(injuryChance({ outcome: 'glance', dist: 0.55, fatigue: 1, impair: 1, mode: 1, difficulty: 1 }) > 0.3)
})

test('placement: centred is stable, far off topples, Casual never topples', () => {
  assert.equal(placeStability(0, { grain: 1 }, 1).state, 'flat')
  assert.equal(placeStability(0.18, { grain: 1 }, 1).state, 'topple')
  assert.equal(placeStability(0.18, { grain: 0 }, 0, 0, 1).state, 'flat')
  assert.equal(placeStability(0.15, { grain: 1 }, 1).state, 'topple')
  assert.equal(placeStability(0.15, { grain: 1 }, 1, 1).state, 'wobble')
})

test('stuck axe: only reversals count, one-way drags never free it, always yankable by 8 s', () => {
  const w = new Wiggle(1)
  for (let i = 0; i < 500; i++) assert.equal(w.feed(40), false)
  const v = new Wiggle(1)
  let freed = false
  for (let i = 0; i < 40 && !freed; i++) freed = v.feed(i % 2 ? -120 : 120)
  assert.ok(freed)
  const normal = new Wiggle(), leveraged = new Wiggle()
  for (const dir of [-1, 1, -1, 1, -1]) {
    normal.feed(150 * dir)
    leveraged.feed(150 * dir, 1.6)
  }
  assert.ok(normal.progress < 1 && leveraged.progress >= 1)
  const t = new Wiggle(1.45)
  let yank = false
  for (let i = 0; i < 8 * 60 + 1; i++) yank = t.step(1 / 60) || yank
  assert.ok(yank)
})

test('chargeAt eases out to 1 and keeps rising on overswing', () => {
  assert.equal(chargeAt(0), 0)
  assert.ok(Math.abs(chargeAt(0.95) - 1) < 1e-9)
  assert.ok(chargeAt(1.2) > 1)
})

test('bleeding: heat bleeds faster, bandage cuts it, faint is patched in non-fatal mode', () => {
  const c = { ...defaults }
  const run = (setup, secs = 10) => {
    const s = new Sauna()
    s.start(c)
    setup(s)
    for (let i = 0; i < secs * 60; i++) s.step(1 / 60, c)
    return s
  }
  const hot = run((s) => { s.wound(0.5, 'shin'); s.bodyHeat = 0.95; s.air = 85; s.stones = 300 })
  const cold = run((s) => { s.wound(0.5, 'shin'); s.outdoors = true; s.bodyHeat = 0.1; s.cold = 0.8 })
  assert.ok(hot.blood < 1 && cold.blood < 1)
  assert.ok(1 - hot.blood > 1 - cold.blood)
  const open = run((s) => { s.wound(0.5, 'shin'); s.outdoors = true }, 5)
  const wrapped = run((s) => { s.wound(0.5, 'shin'); s.outdoors = true; s.bandage = 1 }, 5)
  const ratio = (1 - wrapped.blood) / (1 - open.blood)
  assert.ok(ratio > 0.1 && ratio < 0.2, String(ratio))
  const sauna = run((s) => { s.bandage = 1; s.woundSite = 'shin'; s.air = 85 }, 5)
  const yardB = run((s) => { s.bandage = 1; s.woundSite = 'shin'; s.outdoors = true }, 5)
  assert.ok(sauna.bandage < yardB.bandage)
  const faint = run((s) => { s.wound(0.9, 'shin'); s.blood = 0.24; s.outdoors = true }, 7)
  assert.equal(faint.death, '')
  assert.ok(faint.blood >= 0.35 && faint.bleed === 0)
  const fatal = { ...defaults, realistic: true, fatalRisk: true }
  const s = new Sauna()
  s.start(fatal)
  s.outdoors = true
  s.wound(0.9, 'shin')
  s.blood = 0.04
  for (let i = 0; i < 60 * 20 && !s.death; i++) s.step(1 / 60, fatal)
  assert.equal(s.death, 'Blood loss')
})

test('fuel grade: weighted means through carry and load; ragged burns faster', () => {
  const c = { ...defaults }
  const s = new Sauna()
  s.start(c)
  s.carried = 1
  s.carryGrade(1)
  s.carried = 2
  s.carryGrade(0.4)
  assert.ok(Math.abs(s.carriedGrade - 0.7) < 1e-9)
  assert.ok(gradeBurn(1) < 1 && gradeBurn(0.4) > 1 && gradeBurn(0.6) === 1)
  s.fuel = 2
  s.fuelGrade = 1
  const steady = s.burnSeconds(0.5)
  s.fuelGrade = 0.4
  assert.ok(s.burnSeconds(0.5) < steady)
})

test('round supply follows wood mode even with tap water, restocks and respects pause', () => {
  const s = new Sauna()
  for (const woodSupply of [0, 1]) {
    s.start({ ...defaults, woodSupply })
    for (let i = 0; i < 120; i++) assert.ok(s.takeRound())
    assert.equal(s.rounds, 99)
  }
  const c = { ...defaults, woodSupply: 2, waterSupply: 0, realistic: false }
  s.start(c)
  for (let i = 0; i < 10; i++) assert.ok(s.takeRound())
  assert.equal(s.takeRound(), false)
  s.roundClock = 239.95
  s.paused = true
  s.step(0.1, c)
  assert.equal(s.rounds, 0)
  s.paused = false
  s.step(0.1, c)
  assert.equal(s.rounds, 1)
})

test('a half can split once into smaller sticks that retain moisture and fuel through the rack', () => {
  const b = { ...birch(), moisture: 0.8 }
  const log = splitPiece(b, 0.4)
  assert.equal(fuelValue(log), 1)
  assert.equal(splitNeed(log.half), splitNeed(b) / 2)
  const stick = splitPiece(log.half, 0.62)
  assert.equal(stick.moisture, 0.8)
  assert.equal(stick.half, undefined)
  assert.equal(fuelValue(stick), 0.55)
  const c = { ...defaults, woodSupply: 2 }
  const s = new Sauna()
  s.start(c)
  s.carried = 1
  s.carryGrade(stick)
  s.carried = 2
  s.carryGrade(log)
  assert.equal(s.returnWood(), 2)
  assert.ok(s.takeWood(c))
  assert.equal(s.carriedPiece(), log)
  assert.equal(s.act('wood', c), 'Kindling added')
  assert.equal(s.fuel, 0.55)
  assert.equal(s.fireboxLoad, 0)
  assert.equal(s.fuelGreen, 1)
  s.woodAge = 2
  s.hatchOpen = true
  assert.ok(s.queueWood('sauna'))
  assert.equal(s.fuel, 1.55)
  assert.ok(Math.abs(s.fuelGrade - (0.55 * stick.grade + log.grade) / 1.55) < 1e-8)
})

test('green firewood smokes and heats the stones more slowly than dry wood of equal grade', () => {
  const burn = moisture => {
    const c = { ...defaults }
    const s = new Sauna()
    s.start(c)
    s.loadFuel({ grade: 0.6, moisture })
    s.lit = true
    for (let i = 0; i < 120; i++) s.step(1 / 60, c)
    return s
  }
  const dry = burn(0.12), green = burn(0.8)
  assert.ok(green.stones < dry.stones)
  assert.ok(green.aromas.smoke > 0 && !dry.aromas.smoke)
})

test('config: new chop keys default and clamp', () => {
  // Custom difficulty: raw defaults (a fresh save gets the Relaxed preset instead).
  const d = readConfig({ difficulty: 4 })
  assert.equal(d.chopDifficulty, 1)
  assert.equal(readConfig({}).chopDifficulty, 0)
  assert.equal(d.chopInjury, 0)
  assert.equal(d.chopFx, true)
  const bad = readConfig({ chopDifficulty: 7, chopInjury: -1, chopFx: 'no' })
  assert.equal(bad.chopDifficulty, 1)
  assert.equal(bad.chopInjury, 0)
  assert.equal(bad.chopFx, true)
  assert.equal(readConfig({ chopDifficulty: 2, chopInjury: 2 }).chopInjury, 2)
  assert.ok(splitImpact(0.825, 0) > 25)
})
