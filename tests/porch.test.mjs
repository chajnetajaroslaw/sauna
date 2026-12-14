import test from 'node:test'
import assert from 'node:assert/strict'
import { dimensions, readConfig, Sauna } from '../src/model.ts'
import { applyExperience } from '../src/difficulty.ts'
import { buildGuide } from '../src/guide.ts'
import { StainField } from '../src/stainfield.ts'
import { PeeSystem } from '../src/pee.ts'
import { FireField } from '../src/firefield.ts'
import { SnowPot } from '../src/snowpot.ts'
import { ytKey, withTitles, readHistory } from '../src/ythistory.ts'

const input = {
  holding: '',
  towelSoil: 0,
  nausea: 0,
  gag: 0,
  fireActive: false,
  stainsCount: 0,
  breathingActive: false,
  radarOn: false,
}
const advance = (s, c, seconds) => {
  for (let i = 0; i < seconds * 30; i++) s.step(1 / 30, c)
}

test('Porch supplies stay inside the posts and clear of the door swing', () => {
  for (const width of [3.4, 4.4, 6.4])
    for (const depth of [3.6, 4, 6]) {
      const {
        w,
        rear,
        door,
        porchTowels: t,
        snowStand: p,
      } = dimensions(readConfig({ width, depth }))
      assert.ok(t.x - 0.35 > -w + 0.085 && t.x + 0.35 < door - 0.58)
      assert.ok(p.x - 0.22 > door + 0.58 && p.x + 0.22 < w)
      assert.ok([p, t].every((point) => point.z < rear && point.z > rear - 1.98))
    }
})

test('Guide follows a dip, offers breathwork, drying and rest, and respects Off', () => {
  const c = readConfig({ weather: 1 })
  const s = new Sauna()
  s.start(c)
  s.outdoors = s.swimming = true
  s.enterWater(c, 1)
  advance(s, c, 2)
  assert.ok(s.shiver < 0.24)
  assert.equal(buildGuide(c, s, input).key, 'B')
  c.breathingGame = false
  assert.equal(buildGuide(c, s, input).key, 'W')
  s.swimming = false
  advance(s, c, 1)
  assert.match(buildGuide(c, s, input).subtext, /left of the sauna door/)
  const towel = { ...input, holding: 'towel' }
  assert.equal(buildGuide(c, s, towel).key, 'H')
  s.towelDry(3)
  assert.equal(buildGuide(c, s, towel).highlightLabel, 'Sauna Door')
  s.shiver = 0.5
  assert.match(buildGuide(c, s, input).headline, /warm up/)
  c.guideLevel = 0
  assert.equal(buildGuide(c, s, input).headline, '')
  c.guideLevel = 2
  assert.ok(buildGuide(c, s, input).steps.length >= 5)
})

test('Snow melts before heating, simmers without tar and conserves water and blend at different frame rates', () => {
  for (const fps of [20, 60, 144]) {
    const pot = new SnowPot()
    pot.location = 'held'
    assert.equal(pot.collect(800), 600)
    assert.equal(pot.collect(10), 0)
    pot.infuse('pine', 3)
    pot.infuse('beer', 0.3)
    const air = {}
    pot.location = 'stove'
    pot.step(5, 350, 60, air)
    assert.ok(pot.snow && pot.water && !pot.temp)
    let evap = 0
    for (let i = 0; i < 30 * fps; i++) evap += pot.step(1 / fps, 350, 60, air)
    assert.equal(pot.stage, 'Boiling')
    assert.ok(evap > 45 && evap < 105)
    assert.ok(air.pine > 0 && air.beer > 0 && !air.tar)
    assert.ok(Math.abs(evap + pot.volume - 600) < 1e-6)
    const ladle = pot.draw(200)
    assert.ok(Math.abs(ladle.mix.pine + pot.mix.pine + air.pine / 0.55 - 3) < 1e-6)
    pot.location = 'held'
    const saved = pot.volume
    pot.step(50, 350, 35, air)
    assert.equal(pot.volume, saved)
  }
})

test('Simmering cannot re-burn the previous ladle mix, returning a scoop preserves the normal bucket', () => {
  const s = new Sauna(),
    c = readConfig({ aromaHeatResponse: true })
  s.start(c)
  s.stones = 330
  s.pourMix = { pine: 3 }
  Object.assign(s.pot, { location: 'stove', temp: 100, water: 500, mix: { birch: 1 } })
  advance(s, c, 2)
  assert.ok(s.aromas.birch > 0 && !s.aromas.tar && !s.aromas.pine)
  const before = s.pot.volume
  assert.equal(s.scoopPot(c), 200)
  s.unscoop()
  assert.equal(s.pot.volume, before)
  assert.deepEqual(s.bucketMix, {})
  s.start(c)
  assert.equal(s.pot.volume, 0)
})

test('Melted water from the snow bucket pours into the sauna water bucket with its blend, and stove meltwater can be ladled', () => {
  const c = readConfig({ waterSupply: 1 })
  const s = new Sauna()
  s.start(c)
  assert.equal(s.water, 0)

  // Unmelted snow cannot be poured into the wooden water bucket.
  Object.assign(s.pot, { location: 'held', snow: 300, water: 0, mix: { pine: 3 } })
  assert.equal(s.pourPotToBucket(), 0)
  assert.equal(s.water, 0)

  // Partially melted snow pours only the liquid water and its proportional share of oils.
  Object.assign(s.pot, { location: 'held', snow: 300, water: 300, temp: 40, mix: { pine: 6 } })
  assert.equal(s.pourPotToBucket(), 300)
  assert.equal(s.water, 300)
  assert.equal(s.pot.water, 0)
  assert.equal(s.pot.snow, 300)
  assert.ok(Math.abs(s.bucketMix.pine - 3) < 1e-9)
  assert.ok(Math.abs(s.pot.mix.pine - 3) < 1e-9)

  // Can now scoop from the wooden water bucket and pour on hot stones.
  s.stones = 220
  assert.equal(s.scoop(c), 200)
  assert.equal(s.water, 100)
  assert.match(s.act('pour', c), /Pine.*200 ml/)

  // Respects the 2000 ml bucket cap and leaves overflow in the snow bucket.
  s.water = 1900
  Object.assign(s.pot, { location: 'held', snow: 0, water: 400, temp: 65, mix: { birch: 4 } })
  assert.equal(s.pourPotToBucket(), 100)
  assert.equal(s.water, 2000)
  assert.equal(s.pot.water, 300)
  assert.ok(Math.abs(s.bucketMix.birch - 1) < 1e-9)
  assert.ok(Math.abs(s.pot.mix.birch - 3) < 1e-9)

  // Gather & melt stove pot meltwater can be ladled directly too.
  s.melted = 350
  assert.equal(s.scoopMelted(c), 200)
  assert.equal(s.melted, 150)
  assert.equal(s.loaded, 200)
  s.unscoop()
  assert.equal(s.scoopMelted(readConfig({ waterSupply: 0 })), 0)
})

test('Packing, returning and melting snow conserves partial scoops and their own blends', () => {
  const pot = new SnowPot()
  pot.location = 'held'
  pot.collect(240)
  pot.infuse('pine', 4)
  assert.equal(pot.pack(), false)
  pot.location = 'floor'
  assert.ok(pot.pack())
  assert.equal(pot.pack(), false)
  assert.equal(pot.volume, 90)
  assert.equal(pot.heldBall.mix.pine, 2.5)
  pot.unpack()
  assert.equal(pot.volume, 240)
  assert.equal(pot.mix.pine, 4)
  pot.pack()
  assert.equal(pot.placeBall(), 0)
  pot.infuse('birch', 2)
  pot.pack()
  assert.equal(pot.placeBall(), 1)
  assert.equal(pot.volume, 0)
  assert.equal(pot.pack(), false)
  assert.equal(pot.balls[0].mix.birch, undefined)
  const air = {}
  assert.equal(pot.steamBalls(0.25, 320, air).amount, 0)
  assert.equal(pot.steamBalls(6, 90, air).amount, 0)
  const first = pot.steamBalls(1, 320, air)
  assert.equal(first.amount, 84)
  assert.ok(first.hiss)
  assert.equal(pot.steamBalls(5, 320, air).amount, 156)
  assert.deepEqual(air, { pine: 4, birch: 2 })
  assert.ok(pot.balls.every(b => !b))
})

test('Scooping outdoor yellow snow infuses snow bucket with pee and packs pee snowballs', () => {
  const pot = new SnowPot()
  pot.location = 'held'
  assert.equal(pot.collect(150), 150)
  // Faint or disappeared pee traces below threshold do not infuse.
  assert.equal(pot.infuseSnowPee(150, 0.02), false)
  assert.equal(pot.mix.pee, undefined)

  // Scooping fresh yellow snow infuses pee proportionally.
  assert.equal(pot.infuseSnowPee(150, 0.8), true)
  assert.ok((pot.mix.pee || 0) > 0.5)

  // Mixing clean snow and oil afterwards preserves proportional shares.
  assert.equal(pot.collect(150), 150)
  assert.equal(pot.infuse('pine', 2), true)
  pot.location = 'floor'
  assert.equal(pot.pack(), true)
  assert.ok((pot.heldBall?.mix.pee || 0) > 0.25)
  assert.ok((pot.heldBall?.mix.pine || 0) > 0.9)
})

test('Snow bucket accepts multiple distinct aromas and rebalances cleanly above cap', () => {
  const pot = new SnowPot()
  pot.location = 'held'
  pot.collect(450)
  for (const id of ['pine', 'eucalyptus', 'citrus', 'lavender', 'birch']) {
    assert.equal(pot.infuse(id, 3), true, 'infuse ' + id)
  }
  assert.equal(pot.mix.pine, 3)
  assert.equal(pot.mix.eucalyptus, 3)
  assert.equal(pot.mix.citrus, 3)
  assert.equal(pot.mix.lavender, 3)
  assert.equal(pot.mix.birch, 3)
  // Adding even more beyond the 24-drop cap still blends new aromas in by rebalancing
  for (let i = 0; i < 4; i++) assert.equal(pot.infuse('menthol', 3), true)
  assert.equal(pot.infuse('juniper', 3), true)
  assert.ok((pot.mix.juniper || 0) > 2.5, 'new aroma enters blend even at cap')
  assert.ok((pot.mix.pine || 0) > 0, 'earlier aromas remain in blend')
})

test('Ritual fog builds over time, cools stones and never scorches or reuses ladle oil', () => {
  for (const fps of [20, 60, 144]) {
    const c = readConfig({ aromaHeatResponse: true, vent: 0.1 })
    const s = new Sauna()
    s.start(c)
    s.stones = 350
    s.pourMix = { pine: 3 }
    Object.assign(s.pot, { location: 'floor', snow: 600, mix: { lavender: 3 } })
    for (let i = 0; i < 4; i++) {
      assert.ok(s.pot.pack())
      assert.equal(s.pot.placeBall(), i)
    }
    s.pot.snow = 120
    s.pot.pack()
    assert.equal(s.pot.placeBall(), -1)
    s.pot.unpack()
    let evaporated = 0
    for (let i = 0; i < 6 * fps; i++) {
      s.step(1 / fps, c)
      evaporated += s.snowVapor / fps
      if (i === fps) assert.ok(s.snowVapor > 0 && s.steam > 1)
    }
    assert.ok(Math.abs(evaporated - 600) < 1e-6)
    assert.ok(s.stones < 300 && s.vapour > 7)
    assert.ok(s.ceilingSteam > 1 && s.mist > 0.3)
    assert.ok(s.aromas.lavender > 1 && !s.aromas.tar && !s.aromas.pine)
    assert.equal(s.pot.snow, 120)
    s.start(c)
    assert.equal(s.snowVapor, 0)
    assert.equal(s.pot.location, 'porch')
  }
})

test('Basket accepts ten individual logs, keeps overflow and returns original wood up to the arm limit', () => {
  const s = new Sauna()
  const piece = { grade: 0.76, moisture: 0.32, kindling: true }
  for (let i = 0; i < 9; i++) assert.ok(s.basketLog({ grade: 0.5, moisture: 0.1 }))
  s.carried = 2
  s.carryGrade(piece)
  assert.ok(s.storeLog())
  assert.equal(s.basket.length, 10)
  assert.equal(s.storeLog(), false)
  assert.equal(s.basketLog(piece), false)
  assert.equal(s.carried, 1)
  assert.ok(s.takeBasketLog())
  assert.equal(s.carriedPiece(), piece)
  assert.ok(s.takeBasketLog() && s.takeBasketLog())
  assert.equal(s.takeBasketLog(), false)
  assert.equal(s.basket.length, 7)
})

test('Basket unload keeps excess and transfers the original graded pieces', () => {
  const s = new Sauna()
  s.rack = 20
  s.basket = Array.from({ length: 8 }, (_, i) => ({ grade: i / 10, moisture: i / 20 }))
  const last = s.basket[7]
  assert.equal(s.returnWood(true), 3)
  assert.equal(s.basket.length, 5)
  assert.equal(s.returnWood(true), 0)
  s.takeWood(readConfig({ woodSupply: 2 }))
  assert.equal(s.carriedPiece(), last)
})

test('Cold open firebox cannot spark. Cross-draft heats faster and hot open firebox ignites', () => {
  const c = readConfig({ fireRisk: true, fireSpread: true, draft: 1 })
  const s = new Sauna(),
    f = new FireField(1234)
  Object.assign(s, { burn: 1.5, stones: 90, lit: true, fuel: 4, hatchOpen: true })
  for (let i = 0; i < 60; i++) f.step(0.1, c, s)
  assert.equal(f.stats.active, false)
  const hot = new Sauna()
  Object.assign(hot, { ...s, doorOpen: true })
  advance(s, c, 5)
  advance(hot, c, 5)
  assert.ok(hot.stones > s.stones)
  hot.stones = 220
  assert.equal(hot.fireboxHazard, true)
  hot.hatchOpen = false
  assert.equal(hot.fireboxHazard, false)
})

test('Peaceful holds a long hot session without injury or fuel depletion, Fun restores events', () => {
  const c = readConfig({ vent: 0, draft: 1 })
  applyExperience(c, 'clean')
  const s = new Sauna()
  s.start(c)
  Object.assign(s, { lit: true, fuel: 3, hatchOpen: true, stones: 320, air: 95, bleed: 0.03 })
  advance(s, c, 600)
  assert.ok(s.lit && !s.incapacitated && !s.heatOver && !s.injury && !s.bleed && !s.fire)
  assert.equal(s.fuel, 3)
  assert.equal(c.sicknessMode, 0)
  applyExperience(c, 'fun')
  assert.ok(c.fireRisk && c.peeEnabled && c.manualVomit && !c.fatalRisk)
  advance(s, c, 3)
  assert.ok(s.fire > 0 && s.fuel < 3)
})

test('Indoor floor impacts show on Radar and fully scrub away without a ghost stain', () => {
  const c = readConfig({}),
    s = new Sauna(),
    pee = new PeeSystem(),
    field = new StainField()
  s.bladder = 1
  pee.setHeld(true, s)
  const hits = []
  for (let i = 0; i < 90; i++)
    hits.push(
      ...pee.step(
        1 / 60,
        c,
        s,
        { x: 0, y: 1.44, z: -1.3 },
        { x: 0, y: -0.92, z: 0.39 },
        { x: 0, z: 0 },
        1,
      ).floorHits,
    )
  assert.ok(hits.length)
  const { x, z } = hits[0]
  field.paint('pee', 'indoor', x, z, 0.13, 0.78, 0.03)
  assert.equal(field.clusters('indoor')[0].kind, 'pee')
  assert.equal(field.patch('indoor', x, z, 0.2, 0.79), 0)
  field.scrub('indoor', x, z, 0.25, 4, 0.03)
  assert.equal(field.total('indoor', 'pee'), 0)
  assert.equal(field.clusters('indoor').length, 0)
})

test('Indoor totals match the texture and unchanged impacts skip uploads', () => {
  const field = new StainField()
  function check() {
    const { data, pxPerM } = field.indoor
    const unit = 255 * Math.PI * pxPerM[0] * pxPerM[1] * 0.01 * 0.4
    let active = false
    for (const [ch, kind] of ['blood', 'vomit', 'pee'].entries()) {
      let sum = 0
      for (let i = ch; i < data.length; i += 4) sum += data[i]
      assert.ok(Math.abs(field.total('indoor', kind) - sum / unit) < 1e-9)
      active ||= sum > 0
    }
    assert.equal(field.hasIndoorStains, active)
  }
  for (const kind of ['blood', 'vomit', 'pee']) {
    const hit = () => field.paint(kind, 'indoor', 0, 0, 0.13, 0.78, 0.03)
    hit()
    assert.ok(field.takeDirty('indoor'))
    hit()
    assert.equal(field.takeDirty('indoor'), null)
    check()
  }
  field.scrub('indoor', 0, 0, 0.1, 0.25, 0.03)
  check()
  field.fade(20, { cleanup: false })
  check()
  field.fade(100, { cleanup: false })
  check()
  assert.equal(field.hasIndoorStains, false)
  field.paint('pee', 'indoor', 0, 0, 0.13, 1)
  field.clear()
  check()
})

test('Hot stone steam scales with remaining beer, empty and cold impacts do not steam', () => {
  const c = readConfig({})
  const smash = (amount, temp) => {
    const s = new Sauna()
    s.stones = temp
    s.spillBeerOnStones(amount, c)
    return s.steam
  }
  assert.equal(smash(0, 240), 0)
  assert.equal(smash(1, 45), 0)
  assert.ok(smash(1, 240) > 1.9 * smash(0.5, 240))
})

test('Clearing recent tracks removes their names but keeps named favourites', () => {
  const a = 'https://youtu.be/M7lc1UVf-VE',
    b = 'https://youtube.com/playlist?list=PLabcdefghij'
  const h = readHistory(
    JSON.stringify({
      recent: [a, b],
      favourites: [b],
      titles: { [ytKey(a)]: 'Song', [ytKey(b)]: 'Lake' },
    }),
  )
  assert.deepEqual(withTitles({ ...h, recent: [] }).titles, { [ytKey(b)]: 'Lake' })
})
