import test from 'node:test'
import assert from 'node:assert/strict'
import {
  ingredients,
  ingredient,
  fogParams,
  profile,
  decayMix,
  pourYield,
  exposureOf,
  total,
  describe,
  recipeOf,
} from '../src/infusions.ts'
import { Sauna, defaults, readConfig } from '../src/model.ts'
import {
  aromaCaps,
  moteField,
  moteBudget,
  paletteMix,
  pickSlot,
  hissPlan,
} from '../src/aromafx.ts'

const sat = ([r, g, b]) => Math.max(r, g, b) - Math.min(r, g, b)

test('timber re-emits only oils and only when enabled', () => {
  const c = { ...defaults, woodMemory: true }
  const s = new Sauna()
  s.aromas = { juniper: 1, smoke: .2 }
  for (let i = 0; i < 240; i++) s.step(1/60, c)
  assert.ok(s.woodScent.juniper > .05)
  assert.equal(s.woodScent.smoke, undefined)
  s.aromas = {}
  for (let i = 0; i < 61; i++) s.step(1/60, c)
  assert.ok(s.aromas.juniper > 0)
  c.woodMemory = false
  s.aromas = {}
  for (let i = 0; i < 61; i++) s.step(1/60, c)
  assert.deepEqual(s.aromas, {})
})

test('fogParams: oils only hint at a tint, never neon', () => {
  for (const oil of ingredients) {
    const f = fogParams({ [oil.id]: 1 })
    assert.ok(f.tintAmt * oil.chroma <= 0.3, oil.id + ' tintAmt*chroma')
    assert.ok(f.tintAmt * sat(f.tint) < 0.3, oil.id + ' haze saturation ' + f.tintAmt * sat(f.tint))
    assert.equal(f.absorbAmt, 0, oil.id + ' absorbs nothing')
  }
  // strong doses stay limited as well
  const heavy = fogParams({ lavender: 3 })
  assert.ok(heavy.tintAmt * ingredient('lavender').chroma <= 0.3)
  for (const oil of ingredients) {
    const f = fogParams({ [oil.id]: 1.4 })
    assert.ok(f.tintAmt * sat(f.tint) < 0.4, oil.id + ' even at a heavy dose')
  }
})

test('fogParams: smoke and tar absorb, pee stays obviously yellow', () => {
  const clear = fogParams({ pine: 0.5 })
  const smoky = fogParams({ pine: 0.5, smoke: 0.6 })
  assert.ok(smoky.absorbAmt > 0.3 && clear.absorbAmt === 0)
  assert.ok(smoky.absorb[0] > smoky.absorb[2], 'warm grey-brown')
  const pee = fogParams({ pee: 0.6 })
  assert.ok(pee.tintAmt > 0.3 && pee.tint[0] - pee.tint[2] > 0.25, 'yellow')
  assert.deepEqual(fogParams({}).tint, [1, 1, 1])
  assert.equal(fogParams({ pine: 0.001 }).tintAmt < 0.01, true, 'a trace does not tint')
})

test('profile: clashes, synergy, foul and overdose', () => {
  const citrus = profile({ citrus: 0.8 }).valence
  assert.ok(profile({ citrus: 0.8, smoke: 0.5 }).valence < citrus)
  const solo = (profile({ pine: 0.5 }).valence + profile({ eucalyptus: 0.5 }).valence) / 2
  assert.ok(profile({ pine: 0.5, eucalyptus: 0.5 }).valence > solo, 'synergy bonus')
  assert.ok(profile({ lavender: 0.5, pee: 0.5 }).valence < 0, 'foul wins')
  assert.ok(profile({ citrus: 0.3, pee: 0.4 }).valence < 0)
  // overdosing a lovely oil turns it unpleasant and irritant
  const mild = profile({ eucalyptus: 0.6 }),
    over = profile({ eucalyptus: 2.5 })
  assert.ok(mild.valence > 0.4)
  assert.ok(over.valence < mild.valence - 0.2, 'valence drops above pungency')
  assert.ok(over.irritation / 2.5 > mild.irritation / 0.6, 'irritation per unit rises')
  assert.equal(profile({}).dominantFamily, '')
})

test('named recipes are found and reported by describe()', () => {
  assert.equal(recipeOf({ pine: 1, birch: 1, eucalyptus: 1 })?.id, 'taiga')
  assert.equal(recipeOf({ pine: 1 }), undefined)
  assert.match(describe({ pine: 1, birch: 1, eucalyptus: 1 }), /^Taiga: /)
  assert.equal(recipeOf({ citrus: 1, smoke: 1 })?.clash, true)
})

test('decayMix: citrus fades faster than lavender and tiny amounts are pruned', () => {
  const m = { citrus: 1, lavender: 1, pine: 1e-4 * 1.0001 }
  decayMix(m, 30, { vent: 0.25, door: false })
  assert.ok(m.citrus < m.lavender)
  const k = (id) => ingredient(id).decay
  // half-time ratio equals the decay multiplier ratio
  assert.ok(Math.abs(Math.log(m.citrus) / Math.log(m.lavender) - k('citrus') / k('lavender')) < 1e-9)
  assert.equal('pine' in m, false)
  const old = { citrus: 1 }
  decayMix(old, 10, { vent: 0, door: false }, false)
  assert.ok(Math.abs(old.citrus - Math.exp(-0.3)) < 1e-12, 'per-ingredient off = old uniform rate')
})

test('heat response: oils bloom cleanly up to 220 C and scorch above 220 C into tar', () => {
  const pour = { citrus: 1, pine: 1 }
  const cold = pourYield(pour, 1, 100)
  assert.equal(cold.tar, 0)
  assert.ok(Math.abs(total(cold.out) - 1) < 1e-12, 'below 110 C no bloom either')
  const warm = pourYield(pour, 1, 210)
  assert.equal(warm.tar, 0, 'normal hot stones (210 C) bloom oil without scorching into tar')
  assert.ok(total(warm.out) > 1 && total(warm.out) <= 1 * (1 + 0.5), 'bloom, bounded by gain*(1+bloom)')
  const hot = pourYield(pour, 1, 275)
  assert.ok(hot.tar > 0.1)
  assert.ok(total(hot.out) < total(warm.out), 'oil lost to tar')
  assert.ok(total(hot.out) + hot.tar <= 1 * 1.5 + 1e-9, 'mass never exceeds gain*(1+bloom)')
  assert.equal(pourYield(pour, 1, 275, false).tar, 0, 'heat response off')
  assert.deepEqual(pourYield(pour, 1, 120, false).out, { citrus: 0.5, pine: 0.5 })
})

test('Sauna: overheated stones (>220 C) put tar in the air and emit scorch event, toggle disables it', () => {
  const run = (c, stones = 275) => {
    const s = new Sauna()
    s.start(c)
    s.stones = stones
    s.pourMix = { citrus: 2, pine: 2 }
    s.film = 100
    s.step(1 / 60, c)
    return s
  }
  // Normal hot stones (200 C) do NOT scorch oils into tar
  const normalHot = run({ ...defaults, ladleSteer: false }, 200)
  assert.equal(normalHot.aromas.tar || 0, 0)
  // Overheated stones (275 C) scorch oils into tar and raise a scorch tip event
  const overheated = run({ ...defaults, ladleSteer: false }, 275)
  assert.ok((overheated.aromas.tar || 0) > 0)
  assert.ok(overheated.events.some((e) => e.kind === 'scorch'))
  assert.equal(run({ ...defaults, ladleSteer: false, aromaHeatResponse: false }, 275).aromas.tar || 0, 0)
})

test('exposure: lift-heavy ingredients are smelled more at head height than low down', () => {
  const m = { citrus: 1, pine: 1 }
  const high = exposureOf(m, 1.7),
    low = exposureOf(m, 0.9)
  assert.ok(high.citrus > low.citrus)
  assert.ok(high.pine / low.pine < high.citrus / low.citrus, 'citrus lifts more than pine')
  assert.ok(low.pine > m.pine * 0.9, 'heavy pine lingers low')
  const s = new Sauna()
  s.aromas.citrus = 1
  assert.ok(s.smellAt(1.7).citrus > s.smellAt(0.9).citrus)
})

test('hiss event: set only when hot stones are hit, cleared by the consumer', () => {
  const pour = (stones) => {
    const c = { ...defaults }
    const s = new Sauna()
    s.start(c)
    s.stones = stones
    s.amount = 200
    s.pourAge = 0.9
    s.step(0.05, c)
    return s
  }
  const hot = pour(160)
  assert.ok(hot.hiss && hot.hiss.power > 0.4 && hot.hiss.temp > 150)
  assert.equal(pour(80).hiss, null)
  hot.hiss = null
  hot.step(0.05, { ...defaults })
  assert.equal(hot.hiss, null, 'does not retrigger on later frames')
  assert.equal(hot.stoneTempAt(0, 0), hot.stones)
})

test('config: aromaFx falls back, new oils would be accepted, defaults migrate', () => {
  assert.equal(readConfig({ aromaFx: 9 }).aromaFx, defaults.aromaFx)
  assert.equal(readConfig({ steamQuality: 2 }).aromaFx, 2, 'defaults to the steam detail')
  assert.equal(readConfig({ steamQuality: 2, aromaFx: 0 }).aromaFx, 0)
  assert.equal(readConfig({ aroma: ingredients.length }).aroma, ingredients.length)
  assert.equal(readConfig({ aroma: ingredients.length + 1 }).aroma, 0)
  assert.equal(readConfig({}).aromaRealism, true)
  assert.equal(readConfig({}).aromaHeatResponse, true)
})

test('moteField: deterministic and inside the cabin', () => {
  const w = 2.2,
    rear = -2
  for (let i = 0; i < 200; i++) {
    const t = i * 0.37
    const a = moteField(i, t, w, rear),
      b = moteField(i, t, w, rear, { x: 0, y: 0, z: 0, size: 0, alpha: 0 })
    assert.deepEqual(a, b)
    assert.ok(Math.abs(a.x) <= w && a.z >= rear && a.z <= 2 && a.y > 0.5 && a.y <= 2.5)
    assert.ok(a.alpha <= 1 && a.alpha >= -1 && a.size > 0.003 && a.size < 0.01)
  }
})

test('quality gate: caps scale with aromaFx and the mote budget never exceeds them', () => {
  assert.deepEqual(aromaCaps(0), { motes: 0, hiss: 0, tar: 0, ceiling: 0 })
  assert.ok(aromaCaps(2).motes > aromaCaps(1).motes && aromaCaps(1).motes > 0)
  const air = { eucalyptus: 1.4, birch: 1.4, citrus: 1.4, pine: 1.4 }
  for (const lvl of [0, 1, 2]) {
    const sum = moteBudget(air, aromaCaps(lvl).motes).reduce((a, o) => a + o.n, 0)
    assert.ok(sum <= aromaCaps(lvl).motes)
  }
  assert.equal(moteBudget({ smoke: 1 }, 100).length, 0, 'smoke is a plume, not a mote')
})

test('hissPlan: nothing cold, bigger and busier when hot, capped by quality', () => {
  assert.equal(hissPlan(200, 90, 2).vapour, 0)
  assert.equal(hissPlan(200, 200, 0).vapour, 0)
  const light = hissPlan(200, 200, 1),
    full = hissPlan(200, 200, 2)
  assert.ok(light.vapour <= 10 && full.vapour <= 26 && full.vapour > light.vapour)
  assert.ok(hissPlan(350, 190, 2).power > hissPlan(100, 190, 2).power)
  assert.equal(hissPlan(200, 180, 2, { pine: 0.4 }).embers > 0, true)
  assert.equal(hissPlan(200, 180, 2, { citrus: 0.4 }).embers, 0)
})

test('palette: ranks by share, weights the pour above the room, picks proportionally', () => {
  const p = paletteMix({ citrus: 2 }, { lavender: 1 })
  assert.deepEqual(p.map((e) => e.id), ['citrus', 'lavender'])
  assert.ok(Math.abs(p[0].share - 0.6) < 1e-9)
  assert.equal(paletteMix({}, {}).length, 0)
  assert.equal(pickSlot(p, 0.1), 0)
  assert.equal(pickSlot(p, 0.9), 1)
  assert.equal(pickSlot([], 0.5), -1)
  const many = paletteMix({ eucalyptus: 1, birch: 1, citrus: 1, lavender: 1, pine: 1 }, { smoke: 1, pee: 1, beer: 1 })
  assert.equal(many.length, 6)
})
