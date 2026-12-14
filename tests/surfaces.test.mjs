import test from 'node:test'
import assert from 'node:assert/strict'
import { Sauna, defaults, dimensions } from '../src/model.ts'
import { classifySurface, surfaceCtx } from '../src/surfaces.ts'
import { yard, ground } from '../src/levels.ts'

const c = { ...defaults }
const s = new Sauna()
s.start(c)
const { sx, sz, bx, bz, w, rear } = dimensions(c)

test('stones, bucket, floor and walls classify inside the cabin', () => {
  const ctx = surfaceCtx(c, 0)
  assert.equal(classifySurface(c, s, sx, 1.0, sz, 1.3, 0, ctx).hit, 'stones')
  assert.equal(classifySurface(c, s, bx, 0.7, bz, 0.9, 0, ctx).hit, 'bucket')
  const floor = classifySurface(c, s, 0, 0.02, 0.5, 0.2, 0, ctx)
  assert.equal(floor.hit, 'wood')
  assert.equal(floor.y, 0.03)
  assert.equal(floor.inCabin, true)
  assert.equal(classifySurface(c, s, w - 0.02, 1.2, 0.5, 1.2, 0, ctx).hit, 'wood')
  assert.equal(classifySurface(c, s, 0, 1.2, 0.5, 1.2, 0, ctx).hit, '')
})

test('outdoors: snow when covered, bare ground otherwise, creek water and tub', () => {
  const land = yard(c.level)
  const x = 0, z = -6
  const gy = ground(land, x, z)
  const covered = classifySurface(c, s, x, gy, z, gy + 0.3, 1)
  assert.equal(covered.hit, 'snow')
  assert.equal(covered.inCabin, false)
  const bare = classifySurface(c, s, x, gy, z, gy + 0.3, 0)
  assert.equal(bare.hit, 'ground')
  const tub = classifySurface(c, s, land.tub.x, 0.8, land.tub.z, 1.0, 0)
  assert.equal(tub.hit, 'water')
  assert.ok(Math.abs(tub.y - 0.86) < 1e-9)
})

test('free flight reports no hit and keeps the query height', () => {
  const r = classifySurface(c, s, 0, 1.5, 0.5, 1.6, 0)
  assert.equal(r.hit, '')
  assert.equal(r.y, 1.5)
  assert.ok(rear < 0)
})

test('building the context once matches the one-off call', () => {
  const ctx = surfaceCtx(c, 1)
  for (const [x, y, z, py] of [[sx, 1, sz, 1.4], [0, 0.01, 1, 0.1], [0, 0.4, -6, 0.9]]) {
    assert.deepEqual(classifySurface(c, s, x, y, z, py, 1, ctx), classifySurface(c, s, x, y, z, py, 1))
  }
})

test('snow bucket classifies as snowPot on porch, cabin floor, and stove', () => {
  const { snowStand, snowFloor, potStand } = dimensions(c)
  const local = new Sauna()
  local.start(c)

  local.pot.location = 'porch'
  assert.equal(classifySurface(c, local, snowStand.x, snowStand.y + 0.05, snowStand.z, snowStand.y + 0.25, 1).hit, 'snowPot')

  local.pot.location = 'floor'
  assert.equal(classifySurface(c, local, snowFloor.x, snowFloor.y + 0.05, snowFloor.z, snowFloor.y + 0.25, 0).hit, 'snowPot')

  local.pot.location = 'stove'
  assert.equal(classifySurface(c, local, potStand.x, potStand.y + 0.05, potStand.z, potStand.y + 0.3, 0).hit, 'snowPot')

  // Held pot does not collide as a stationary prop.
  local.pot.location = 'held'
  assert.notEqual(classifySurface(c, local, snowFloor.x, snowFloor.y + 0.05, snowFloor.z, snowFloor.y + 0.25, 0).hit, 'snowPot')
})
