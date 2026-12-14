import test from 'node:test'
import assert from 'node:assert/strict'
import { Meal, Prep, flipTime } from '../src/cooking.ts'
import { Sauna, defaults } from '../src/model.ts'

test('Timing, flips, doneness, tenderize vs score, and burning', () => {
  const prep = new Prep('sausage')
  assert.equal(prep.mode, 'score')
  assert.equal(prep.cut(), false)
  assert.equal(prep.cut(), undefined)
  for (let i = 0; i < 3; i++) {
    for (
      let j = 0;
      j < 300 && (prep.stroke < 0.35 || Math.abs(prep.aim - prep.mark) > 0.09);
      j++
    )
      prep.step(1 / 60)
    assert.ok(prep.cut())
  }
  const m = prep.meal
  // Slower, more realistic grilling pace: 4.5s should still be undercooked!
  m.cook(4.5)
  assert.ok(m.heat[0] < 1)
  m.cook(8.5)
  assert.ok(m.heat[0] > 1)
  assert.equal(m.state, 'Undercooked')
  m.flip()
  assert.equal(m.flip(), false)
  m.cook(flipTime)
  assert.equal(m.heat[1], 0)
  m.cook(13)
  assert.equal(m.state, 'Ready')
  assert.equal(m.doneness, 'Golden')
  m.cook(14)
  assert.equal(m.state, 'Burnt')

  // Steak uses the tenderize & season mallet minigame instead of cutting!
  const steakPrep = new Prep('steak')
  assert.equal(steakPrep.mode, 'tenderize')
  const st = steakPrep.meal
  st.cook(22)
  st.flip()
  st.cook(flipTime + 22)
  assert.equal(st.state, 'Ready')
  assert.equal(st.doneness, 'Medium-rare')
})
test('Hot stoves cook independently, only the cabin perfumes the room', () => {
  const s = new Sauna(),
    c = { ...defaults }
  s.grill = [new Meal('steak'), new Meal('sausage')]
  s.step(0.1, c)
  assert.equal(s.grill[0].heat[0], 0)
  s.tubHeat = 1
  s.stones = 170
  s.step(0.1, c)
  assert.ok(s.grill[1].heat[0] > 0 && s.aromas.steak > 0 && !s.aromas.sausage)
  const value = s.aromas.steak
  s.grill[0] = null
  s.doorOpen = true
  s.step(0.1, c)
  assert.ok(s.aromas.steak < value)
})
test('Hunger and sickness only affect Realistic and pause with play', () => {
  const s = new Sauna(),
    c = { ...defaults }
  s.bite(new Meal('steak'), c)
  assert.equal(s.appetite.poison, 0)
  c.hunger = true // difficulty key (IDEAS.md A5); realistic is derived now
  s.bite(new Meal('steak'), c)
  assert.ok(s.pace < 1)
  s.paused = true
  s.step(1, c)
  assert.equal(s.appetite.poison, 36)
  s.paused = false
  s.appetite.fullness = 0.1
  const m = new Meal('steak')
  m.heat = [1, 1]
  s.bite(m, c)
  assert.ok(s.appetite.fullness > 0.2 && m.bites === 4)
  s.start(c)
  assert.equal(s.pace, 1)
})
