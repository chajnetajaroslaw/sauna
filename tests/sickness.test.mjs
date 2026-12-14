import test from 'node:test'
import assert from 'node:assert/strict'
import { Sauna, defaults, readConfig } from '../src/model.ts'
import { SickSystem, GAG_TIME, SAFE_START } from '../src/sickness.ts'
import { VomitSystem, MAX_PARCELS } from '../src/vomit.ts'
import { StainField } from '../src/stainfield.ts'

const mk = (patch = {}) => {
  const c = { ...defaults, sicknessMode: 2, ...patch }
  const s = new Sauna()
  s.start(c)
  return { c, s }
}
const seeded = (seed = 7) => {
  const next = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (let i = 0; i < 8; i++) next()
  return next
}
const P = { headY: 1.5, outdoors: false }
function run(sick, s, c, seconds, p = P, dt = 0.1) {
  const events = []
  for (let t = 0; t < seconds; t += dt) {
    events.push(sick.step(dt, c, s, p))
  }
  return events
}

test('nausea rises with pee aroma at head height and falls outdoors or with the door open', () => {
  const rise = (aroma) => {
    const { c, s } = mk()
    s.aromas.pee = aroma
    const sick = new SickSystem(seeded())
    run(sick, s, c, 20)
    return sick.nausea
  }
  assert.ok(rise(0.3) > 0.02)
  assert.ok(rise(0.9) > rise(0.3), 'more pee, more nausea')
  const { c, s } = mk()
  s.aromas.pee = 0.9
  const sick = new SickSystem(seeded())
  run(sick, s, c, 20)
  const peak = sick.nausea
  assert.ok(peak > 0.2)
  const out = new SickSystem(seeded())
  out.nausea = peak
  run(out, s, c, 20, { headY: 1.5, outdoors: true })
  assert.ok(out.nausea < peak - 0.1 || out.nausea < 0.05 || out.nausea < peak, 'falls outdoors')
  s.doorOpen = true
  s.aromas = {}
  const door = new SickSystem(seeded())
  door.nausea = peak
  run(door, s, c, 10)
  assert.ok(door.nausea < peak)
})

test('mode 0 fires nothing; mode 1 coughs but never vomits', () => {
  const { c, s } = mk({ sicknessMode: 0 })
  s.aromas.pee = 1.5
  s.smoke = 1
  const off = new SickSystem(seeded())
  const evs = run(off, s, c, 60)
  assert.ok(evs.every((e) => !e.cough && !e.vomit && !e.gagStarted && !e.coughBark))
  assert.equal(off.nausea, 0)

  const m1 = mk({ sicknessMode: 1 })
  m1.s.aromas.pee = 1.5
  m1.s.aromas.smoke = 1.4
  m1.s.smoke = 1
  const sick = new SickSystem(seeded())
  sick.clock = 100
  const e1 = []
  for (let i = 0; i < 1500; i++) {
    m1.s.aromas.pee = 1.5
    e1.push(sick.step(0.1, m1.c, m1.s, P))
  }
  assert.ok(e1.some((e) => e.cough), 'coughs')
  assert.ok(e1.every((e) => !e.vomit), 'no vomit in mode 1')
  assert.ok(sick.nausea > 0.6)
})

test('cough cadence follows irritation', () => {
  const { c, s } = mk({ sicknessMode: 1 })
  const fits = (irr) => {
    const sick = new SickSystem(seeded(3))
    let n = 0
    for (let i = 0; i < 600; i++) {
      sick.irritation = irr // hold the level to measure the cadence only
      if (sick.step(0.1, c, s, P).cough) n++
    }
    return n
  }
  assert.equal(fits(0.1), 0, 'no fits at 0.1')
  const heavy = fits(0.8)
  assert.ok(60 / heavy < 4, 'average interval under 4 s at 0.8: ' + 60 / heavy)
  assert.ok(fits(0.4) < heavy)
  const sick = new SickSystem(seeded())
  let seen
  for (let i = 0; i < 400 && !seen; i++) {
    sick.irritation = 0.9
    seen = sick.step(0.1, c, s, P).cough
  }
  assert.equal(seen.heavy, true)
})

function nauseated(extra = {}) {
  const m = mk(extra)
  const sick = new SickSystem(seeded())
  sick.clock = SAFE_START + 5
  sick.nausea = 0.95
  m.s.aromas.pee = 1.5 // keep the pressure on
  return { ...m, sick }
}

test('pre-vomit warning lasts 1.6 s and then vomits; aftermath applies', () => {
  const { c, s, sick } = nauseated()
  s.alcohol = 0.8
  s.appetite.fullness = 1
  let started = -1,
    vomited = -1,
    t = 0
  for (; t < 60 && vomited < 0; t += 0.05) {
    s.aromas.pee = 1.5
    const e = sick.step(0.05, c, s, P)
    if (e.gagStarted && started < 0) started = t
    if (e.vomit) vomited = t
  }
  assert.ok(started >= 0 && vomited > started)
  assert.ok(Math.abs(vomited - started - GAG_TIME) < 0.12, 'warning ~1.6 s: ' + (vomited - started))
  assert.equal(sick.nausea, 0.25 + 0 * 1, 'nausea drops to 0.25')
  assert.ok(s.alcohol < 0.69)
  assert.ok(s.appetite.fullness <= 0.75 + 1e-9)
  assert.equal(sick.vomitCooldown, 45)
  assert.equal(sick.immunity, 25)
})

test('opening the door or going outside during the warning cancels it', () => {
  const { c, s, sick } = nauseated()
  let e
  for (let i = 0; i < 100 && !(e = sick.step(0.05, c, s, P)).gagStarted; i++);
  assert.ok(e.gagStarted)
  s.doorOpen = true
  const next = sick.step(0.05, c, s, P)
  assert.equal(next.gagCancelled, true)
  assert.equal(sick.gag, 0)
  // outdoors variant
  const b = nauseated()
  for (let i = 0; i < 100 && !b.sick.step(0.05, b.c, b.s, P).gagStarted; i++);
  assert.equal(b.sick.step(0.05, b.c, b.s, { headY: 1.5, outdoors: true }).gagCancelled, true)
})

test('vomit gating: cooldown, immunity, early session, paused, incapacitated', () => {
  const noVomit = (setup, peeAroma = 1.5) => {
    const { c, s, sick } = nauseated()
    s.aromas.pee = peeAroma
    setup({ c, s, sick })
    for (let t = 0; t < 12; t += 0.05) {
      s.aromas.pee = peeAroma
      sick.nausea = Math.max(sick.nausea, 0.95)
      if (sick.step(0.05, c, s, P).vomit) return false
    }
    return true
  }
  assert.equal(noVomit(({ sick }) => (sick.vomitCooldown = 45), 0.8), true, 'cooldown holds in moderate air')
  assert.equal(noVomit(({ sick }) => (sick.clock = 0)), true, 'first 20 s')
  assert.equal(noVomit(({ s }) => (s.paused = true)), true, 'paused')
  assert.equal(noVomit(({ s }) => (s.blackout = 5)), true, 'incapacitated')
  assert.equal(noVomit(() => {}), false, 'control: it does vomit')
  // In very bad / toxic air, player auto-pukes again after a randomized moderate delay (~8-18 s, not too often)
  {
    const gaps = []
    for (const seed of [7, 19, 41, 83, 127]) {
      const m = mk()
      const sick = new SickSystem(seeded(seed))
      sick.clock = SAFE_START + 5
      sick.nausea = 0.95
      m.s.aromas.pee = 1.5
      let firstAt = -1,
        secondAt = -1
      for (let t = 0; t < 30; t += 0.05) {
        m.s.aromas.pee = 1.5
        if (sick.step(0.05, m.c, m.s, P).vomit) {
          if (firstAt < 0) firstAt = t
          else {
            secondAt = t
            break
          }
        }
      }
      assert.ok(firstAt >= 0 && secondAt > firstAt, 'vomits a second time in very bad air')
      const gap = secondAt - firstAt
      assert.ok(gap >= 7 && gap <= 20, 'repeat auto-puke delay is moderate (~8-18 s): ' + gap.toFixed(2))
      gaps.push(gap)
    }
    assert.ok(Math.max(...gaps) - Math.min(...gaps) > 2.5, 'repeat delay varies randomly across runs: ' + gaps.map((g) => g.toFixed(1)).join(', '))
  }
  // immunity slows the build-up to about 30 percent
  const build = (imm) => {
    const { c, s } = mk()
    s.aromas.pee = 0.9
    const sick = new SickSystem(seeded())
    sick.immunity = imm
    run(sick, s, c, 8)
    return sick.nausea
  }
  assert.ok(build(25) < build(0) * 0.5)
})

test('anti-puke QTE: hitting sweet spot cancels vomit, escalates difficulty, and drunkness shrinks the zone', () => {
  const triggerQte = (sick, s, c) => {
    sick.clock = SAFE_START + 5
    sick.vomitCooldown = 0
    sick.nausea = 1
    s.aromas.pee = 1.5
    let started = false
    for (let i = 0; i < 60 && !started; i++) {
      if (sick.step(0.05, c, s, P).gagStarted && sick.qteSnapshot().active) started = true
    }
    assert.ok(started, 'QTE starts on impending vomit')
    return sick.qteSnapshot()
  }

  // 1. Sober hit inside sweet spot saves & escalates streak (zone gets narrower on next wave)
  const { c, s } = mk()
  const sick = new SickSystem(seeded(11))
  const first = triggerQte(sick, s, c)
  const width0 = first.hi - first.lo
  assert.ok(width0 > 0.24, 'initial sober zone is fair: ' + width0)
  // Step until cursor enters sweet spot, then press N
  let hitWindow = false
  for (let i = 0; i < 60; i++) {
    if (sick.qteSnapshot().inZone) {
      hitWindow = true
      break
    }
    sick.step(0.02, c, s, P)
  }
  assert.ok(hitWindow, 'cursor sweeps into sweet spot')
  assert.equal(sick.fightDown(c), true, 'tapping in zone swallows it down')
  assert.equal(sick.gag, 0)
  assert.equal(sick.gagStreak, 1)
  assert.equal(sick.qteSnapshot().result, 'saved')

  // Next gag in same bout has a tighter zone
  const second = triggerQte(sick, s, c)
  const width1 = second.hi - second.lo
  assert.ok(width1 < width0 * 0.85, `streak shrinks zone: ${width1.toFixed(3)} < ${width0.toFixed(3)}`)

  // 2. Missing outside the zone fails and triggers vomit shortly after
  let outside = false
  for (let i = 0; i < 60; i++) {
    if (!sick.qteSnapshot().inZone) {
      outside = true
      break
    }
    sick.step(0.02, c, s, P)
  }
  assert.ok(outside)
  assert.equal(sick.fightDown(c), false, 'tapping outside zone misses')
  assert.equal(sick.qteSnapshot().result, 'missed')
  let vomited = false
  for (let i = 0; i < 20; i++) {
    if (sick.step(0.02, c, s, P).vomit) vomited = true
  }
  assert.ok(vomited, 'missing QTE leads directly into vomit')
  assert.equal(sick.gagStreak, 0, 'streak resets after vomiting')

  // 3. Drunkness modifier shrinks the sweet-spot zone noticeably even on first try
  const drunkRun = mk()
  drunkRun.s.alcohol = 0.9
  const drunkSick = new SickSystem(seeded(11))
  const drunkQte = triggerQte(drunkSick, drunkRun.s, drunkRun.c)
  const drunkWidth = drunkQte.hi - drunkQte.lo
  assert.ok(drunkQte.impair > 0.5, 'impairment active when drunk')
  assert.ok(drunkWidth < width0 * 0.78, `drunk shrinks zone: ${drunkWidth.toFixed(3)} < ${width0.toFixed(3)}`)

  // 4. Mode 1 never allows fightDown
  const m1 = mk({ sicknessMode: 1 })
  const s1 = new SickSystem(seeded())
  s1.gag = 1
  assert.equal(s1.fightDown(m1.c), false)
})

test('kneeling smells heavy ingredients more than standing (exposure interplay)', () => {
  const nz = (headY) => {
    const { c, s } = mk()
    s.aromas.pee = 0.6 // pee lift 0.4: heavy
    const sick = new SickSystem(seeded())
    return sick.inputs(c, s, { headY, outdoors: false }).U
  }
  assert.ok(nz(0.9) > nz(1.7))
})

test('config: sicknessMode falls back and defaults allow vomit in very bad air', () => {
  assert.equal(readConfig({ sicknessMode: 7 }).sicknessMode, 2)
  assert.equal(readConfig({}).sicknessMode, 2)
  assert.equal(readConfig({ sicknessMode: 1 }).sicknessMode, 1)
  assert.equal(readConfig({ sicknessMode: 2 }).sicknessMode, 2)
  assert.equal(readConfig({ sicknessSens: 9 }).sicknessSens, 1)
  assert.equal(readConfig({}).vomitCleanup, true)
  assert.equal(readConfig({}).manualVomit, true)
  assert.equal(readConfig({}).immuneSmoke, false)
  assert.equal(readConfig({}).immuneAir, false)
  assert.equal(readConfig({}).devPanel, false)
})

test('manual puking toggles on/off, spawns particles and dirt, and relieves nausea', () => {
  const { c, s } = mk({ manualVomit: true })
  s.start(c)
  s.alcohol = 0.7
  s.appetite.fullness = 0.8
  const sick = new SickSystem(seeded())
  sick.nausea = 0.78
  sick.queasy = true
  sick.gag = 1.0
  const v = new VomitSystem(29)
  assert.equal(v.toggleManual(0.85, 0.5), true)
  assert.equal(v.manual, true)
  const stains = []
  let heaves = 0
  let totalDropped = 0
  for (let i = 0; i < 80; i++) {
    const r = v.step(1 / 60, c, s, { x: 0, y: 1.4, z: 0.4 }, { x: 0, y: -0.2, z: 1 }, { x: 0, z: 0 }, 0)
    stains.push(...r.stains)
    if (r.heaveStarted) heaves++
    if (r.manual) totalDropped += sick.relieveByPuke(1 / 60, r.heaveStarted, r.heaving, s)
  }
  assert.ok(heaves >= 2, 'manual mode fires rhythmic heave pulses: ' + heaves)
  assert.ok(stains.length > 0, 'manual puking creates dirt/stains')
  assert.ok(totalDropped > 0.5, 'manual puking relieves nausea: ' + totalDropped)
  assert.ok(sick.nausea < 0.25, 'nausea dropped substantially: ' + sick.nausea)
  assert.equal(sick.gag, 0, 'manual puking clears pending gag warning')
  assert.ok(s.alcohol < 0.7, 'slightly trims alcohol')
  assert.ok(s.appetite.fullness < 0.8, 'slightly trims fullness')

  // Toggling off stops emitting immediately while letting parcels finish landing.
  assert.equal(v.toggleManual(), false)
  assert.equal(v.manual, false)
  for (let i = 0; i < 180; i++) {
    v.step(1 / 60, c, s, { x: 0, y: 1.4, z: 0.4 }, { x: 0, y: -0.2, z: 1 }, { x: 0, z: 0 }, 0)
  }
  assert.equal(v.parcels.length, 0)
  assert.equal(v.active, false)

  // Disabling manualVomit stops an active manual puke immediately.
  v.setManual(true, 0.8)
  c.manualVomit = false
  const stopped = v.step(1 / 60, c, s, { x: 0, y: 1.4, z: 0.4 }, { x: 0, y: -0.2, z: 1 }, { x: 0, z: 0 }, 0)
  assert.equal(stopped.manual, false)
  assert.equal(v.manual, false)
})

test('immuneSmoke ignores cigarette smoke; immuneAir ignores all bad air, scents and stale-air distress', () => {
  // Smoke immunity: heavy cabin smoke produces zero nausea and zero irritation.
  const mSmoke = mk({ immuneSmoke: true })
  mSmoke.s.aromas.smoke = 1.4
  mSmoke.s.smoke = 1
  const sickSmoke = new SickSystem(seeded())
  run(sickSmoke, mSmoke.s, mSmoke.c, 25)
  assert.equal(sickSmoke.nausea, 0, 'immuneSmoke prevents smoke nausea')
  assert.equal(sickSmoke.irritation, 0, 'immuneSmoke prevents smoke irritation')
  // Yet foul non-smoke aroma (pee) still affects a smoke-only immune player.
  mSmoke.s.aromas.pee = 1.2
  run(sickSmoke, mSmoke.s, mSmoke.c, 15)
  assert.ok(sickSmoke.nausea > 0.1, 'pee still causes nausea when only smoke-immune')

  // Bad air immunity: smoke + pee + vomit + stale air cause zero nausea, zero irritation, zero distress.
  const mAir = mk({ immuneAir: true, airRisk: true, fatalRisk: true })
  mAir.s.aromas.pee = 1.5
  mAir.s.aromas.vomit = 1.5
  mAir.s.aromas.smoke = 1.5
  mAir.s.smoke = 1
  mAir.s.air = 92
  mAir.c.vent = 0
  mAir.s.oxygen = 0.2
  mAir.s.step(0.1, mAir.c)
  assert.equal(mAir.s.distress, 0, 'immuneAir prevents stale-air distress')
  const sickAir = new SickSystem(seeded())
  run(sickAir, mAir.s, mAir.c, 25)
  assert.equal(sickAir.nausea, 0, 'immuneAir prevents aroma/smoke nausea')
  assert.equal(sickAir.irritation, 0, 'immuneAir prevents aroma/smoke/air irritation')
})

// ---------------------------------------------------------------------------
function vomitRun(s, c, eye, fwd, seconds = 4, power = 0.8) {
  const v = new VomitSystem(11)
  v.start(power)
  const stains = []
  let maxP = 0,
    hitStone = 0,
    hitBucket = 0
  for (let t = 0; t < seconds; t += 1 / 60) {
    const r = v.step(1 / 60, c, s, eye, fwd, { x: 0, z: 0 }, 0)
    stains.push(...r.stains)
    hitStone += r.stoneAmount
    hitBucket += r.bucketAmount
    maxP = Math.max(maxP, v.parcels.length)
  }
  return { v, stains, maxP, hitStone, hitBucket }
}

test('VomitSystem: parcel count, lifetime and mass bookkeeping', () => {
  const { c, s } = mk()
  s.start(c)
  const eye = { x: 0, y: 1.4, z: 0.5 },
    fwd = { x: 0, y: -0.1, z: 1 }
  const { v, stains, maxP, hitStone, hitBucket } = vomitRun(s, c, eye, fwd)
  assert.ok(v.emitted > 0.6 && v.emitted < 1.6, 'total emitted share ~1: ' + v.emitted)
  assert.ok(maxP <= MAX_PARCELS)
  assert.equal(v.parcels.length, 0, 'all parcels die within 3 s of the last heave')
  assert.equal(v.active, false)
  const landed = stains.reduce((a, st) => a + st.amount, 0) + hitStone + hitBucket
  assert.ok(Math.abs(landed - v.emitted) < 1e-9, 'stain amount is conserved: ' + landed + ' vs ' + v.emitted)
  assert.ok(stains.every((st) => st.indoors))
  const count = Math.round(v.emitted * 90)
  assert.ok(count >= 60 && count <= 140, 'parcel count ' + count)
})

test('VomitSystem: stones raise vomit aroma and cool the stones, the bucket gets sick water', () => {
  const m = mk()
  m.s.start(m.c)
  m.s.stones = 150
  const sx = 4.4 / 2 - 1.11,
    sz = 0.76
  const before = m.s.stones
  const r = vomitRun(m.s, m.c, { x: sx, y: 1.5, z: sz - 0.9 }, { x: 0, y: -0.4, z: 1 })
  assert.ok(r.hitStone > 0.05, 'hits the stones')
  assert.ok((m.s.aromas.vomit || 0) > 0.1)
  assert.ok(m.s.stones < before)

  const b = mk()
  b.s.start(b.c)
  const bx = 4.4 / 2 - 1.11 + 0.47,
    bz = -0.35
  const rb = vomitRun(b.s, b.c, { x: bx, y: 1.3, z: bz - 0.5 }, { x: 0, y: -0.7, z: 1 })
  assert.ok(rb.hitBucket > 0.01)
  assert.ok((b.s.bucketMix.vomit || 0) > 0.01)
})

test('indoor stain keeps the cabin smelling until it is cleaned', () => {
  const { c, s } = mk()
  s.start(c)
  s.indoorStain = 1
  for (let i = 0; i < 600; i++) s.step(0.1, c)
  const smelly = s.aromas.vomit || 0
  assert.ok(smelly > 0.2, 'stain smells: ' + smelly)
  s.indoorStain = 0
  for (let i = 0; i < 6000; i++) s.step(0.1, c)
  assert.ok((s.aromas.vomit || 0) < smelly * 0.2, 'cleaning stops the source')
})

test('StainField: paint, scrub to zero, indoor never fades, yard fades slowly', () => {
  const f = new StainField()
  f.paint('vomit', 'indoor', 0.5, 0.5, 0.15, 1, 0.03)
  const total = f.total('indoor', 'vomit')
  assert.ok(total > 0.5)
  f.fade(600, { cleanup: true })
  assert.ok(Math.abs(f.total('indoor', 'vomit') - total) < 1e-9, 'never fades indoors')
  f.paint('vomit', 'yard', 2, -3, 0.2, 1, 0)
  const y = f.total('yard', 'vomit')
  f.fade(30, { cleanup: true })
  assert.ok(f.total('yard', 'vomit') < y && f.total('yard', 'vomit') > y * 0.9 && f.total('yard', 'vomit') > y * 0.94)
  let removed = 0
  for (let i = 0; i < 30; i++) removed += f.scrub('indoor', 0.5, 0.5, 0.3, 0.2, 0.03)
  assert.ok(removed > 0.5)
  assert.ok(f.total('indoor', 'vomit') < 0.02, 'cleaned to ~0')
  // vomitCleanup off: indoor stains fade on their own after 90 s
  f.paint('vomit', 'indoor', 0.5, 0.5, 0.15, 1, 0.03)
  f.fade(120, { cleanup: false })
  assert.ok(f.total('indoor', 'vomit') < 0.3)
})
