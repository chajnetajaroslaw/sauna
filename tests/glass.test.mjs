import test from 'node:test'
import assert from 'node:assert/strict'
import {
  BRUSH,
  MAX_STAMPS_PER_CALL,
  createGlassField,
  featherProfile,
  clearHalfLife,
  maxCurvature,
} from '../src/glassField.ts'

const W = 4.4
const field = () => createGlassField(() => W)
// Pane centre in world space for width 4.4: x in (-2.01, 0.6), y in (0.928, 2.385)
const X0 = -1.4,
  Y0 = 1.65

function clearCount(f) {
  let n = 0
  for (let i = 0; i < f.data.length; i += 4) if (f.data[i] > 128) n++
  return n
}
function drag(f, brush, dt = 0.1) {
  // 0.5 m path in 10 steps
  for (let i = 0; i <= 10; i++) f.stroke({ x: X0 + i * 0.05, y: Y0 }, brush, dt)
  f.end(brush)
}

test('a palm stroke clears more area than a finger stroke over the same path', () => {
  const a = field(),
    b = field()
  drag(a, BRUSH.finger)
  drag(b, BRUSH.palm)
  assert.ok(clearCount(b) > clearCount(a) * 2, `${clearCount(b)} vs ${clearCount(a)}`)
})

test('feather profile is monotonic and zero at the rim', () => {
  for (const feather of [0.25, 0.35, 0.5]) {
    let last = 2
    for (let r = 0; r <= 1.0001; r += 0.01) {
      const v = featherProfile(r, feather)
      assert.ok(v <= last + 1e-12, 'monotonic non-increasing')
      last = v
    }
    assert.equal(featherProfile(1, feather), 0)
    assert.equal(featherProfile(1 - feather - 0.01, feather), 1)
  }
})

test('bezier smoothing bounds the turning angle of a jittered stroke', () => {
  const brush = BRUSH.palm
  // jittered input vs what the raw polyline would do
  const pts = []
  for (let i = 0; i < 30; i++) pts.push({ x: X0 + i * 0.02, y: Y0 + (i % 2 ? 0.02 : -0.02) })
  const raw = maxCurvature(pts)
  // Sample the smoothed curve using the same midpoint/control scheme the field uses
  const curve = []
  let cur = pts[0]
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1],
      end = { x: (prev.x + pts[i].x) / 2, y: (prev.y + pts[i].y) / 2 }
    for (let t = 0.25; t <= 1.0001; t += 0.25) {
      const u = 1 - t
      curve.push({
        x: u * u * cur.x + 2 * u * t * prev.x + t * t * end.x,
        y: u * u * cur.y + 2 * u * t * prev.y + t * t * end.y,
      })
    }
    cur = end
  }
  assert.ok(raw > 2, 'input zig-zags hard: ' + raw)
  assert.ok(maxCurvature(curve) < 1.0, 'smoothed curve turns gently: ' + maxCurvature(curve))
  // and the field still paints it without error
  const f = field()
  for (const p of pts) f.stroke(p, brush, 0.016)
  f.end(brush)
  assert.ok(clearCount(f) > 0)
})

test('half-life regrowth: thick steam fogs back in ~16 s, a dry room in ~140 s', () => {
  const timeToHalf = (cond) => {
    const f = field()
    f.stroke({ x: X0, y: Y0 }, BRUSH.towel, 0)
    f.end(BRUSH.towel)
    const probe = { x: X0, y: Y0 }
    let t = 0
    while (f.pixel(probe)[0] >= 128 && t < 400) {
      f.update(0.15, cond)
      t += 0.15
    }
    return t
  }
  const wet = timeToHalf(1),
    dry = timeToHalf(0)
  assert.ok(wet > 16 * 0.75 && wet < 16 * 1.4, 'thick steam: ' + wet)
  assert.ok(dry > 140 * 0.8 && dry < 140 * 1.25, 'dry room: ' + dry)
  assert.equal(clearHalfLife(1, 0) > clearHalfLife(1, 1), true)
  assert.equal(clearHalfLife(1, 2) < clearHalfLife(1, 1), true)
})

test('fast strokes smear instead of clearing fully', () => {
  const slow = field(),
    fast = field()
  const brush = BRUSH.palm
  for (const [f, dt] of [
    [slow, 100],
    [fast, 0.02],
  ]) {
    for (let i = 0; i <= 8; i++) f.stroke({ x: X0 + i * 0.06, y: Y0 }, brush, dt)
    f.end(brush)
  }
  const centre = { x: X0 + 0.24, y: Y0 }
  assert.equal(slow.pixel(centre)[0], 255)
  assert.ok(fast.pixel(centre)[0] < 255 && fast.pixel(centre)[0] >= 255 * 0.45 - 2)
})

test('a huge jump never exceeds MAX_STAMPS_PER_CALL and still covers the gap', () => {
  const f = field()
  f.stroke({ x: X0, y: Y0 }, BRUSH.finger, 0.1)
  f.stroke({ x: X0 + 1.0, y: Y0 }, BRUSH.finger, 0.1)
  assert.ok(f.lastStamps <= MAX_STAMPS_PER_CALL)
  assert.ok(f.lastStamps >= MAX_STAMPS_PER_CALL - 1)
})

test('wiping leaves a wet rim in the B channel; breath fog is removed under the brush', () => {
  const f = field()
  f.fog({ x: X0, y: Y0 }, 0.3, 1)
  assert.ok(f.pixel({ x: X0, y: Y0 })[1] > 100)
  f.stroke({ x: X0, y: Y0 }, BRUSH.towel, 0)
  const [r, g, b] = f.pixel({ x: X0, y: Y0 })
  assert.equal(r, 255)
  assert.ok(g < 5)
  assert.ok(b > 40)
})
