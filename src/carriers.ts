import type { Material } from '@babylonjs/core/Materials/material'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import type { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { Batch, Surface as S, V, pi } from './geometry'
import { clamp, dimensions, smooth, type Config, type Sauna } from './model'
import { ballSize, ballSpots, placementTime, type SnowPot } from './snowpot'
import { blend, type Mix } from './infusions'
import { ground, yard, yardClear, waterline } from './levels'
import type { Sound } from './audio'

export function potSpot(room: ReturnType<typeof dimensions>, location: SnowPot['location']) {
  return location === 'floor' ? room.snowFloor : location === 'stove' ? room.potStand : room.snowStand
}

// Keep the tint on the mesh so a later dose cannot recolour snow already on the stones.
function packedSnow(m: Material, name: string, radius: number, height: number) {
  const batch = new Batch()
  batch.oval(0, 0, 0, radius, height, radius, S.PackedSnow, 1, 0.075, 0, 0, 24)
  const mesh = batch.build(name, m, true)
  let last = ''
  function tint(mix: Mix) {
    const key = JSON.stringify(mix)
    if (key === last) return
    last = key
    const rgb = blend(mix, i => i.color, [0.88, 0.94, 1])
    for (let i = 0; i < batch.color.length; i += 4)
      for (let k = 0; k < 3; k++) batch.color[i + 1 + k] = rgb[k]
    mesh.updateVerticesData('color', batch.color)
  }
  tint({})
  return { mesh, tint }
}

export function basketSpot(c: Config) {
  const land = yard(c.level)
  const x = land.stump.x - 1.08,
    z = land.stump.z - 0.62
  return { x, y: ground(land, x, z) + 0.16, z }
}

/** Sample the rotating log along its length so even a tip clipping the rim counts. */
export function hitsBasket(mesh: Mesh, basket: ReturnType<typeof basketSpot>, radius: number) {
  const { position: p, rotation: rot } = mesh
  const x = p.x - basket.x, y = p.y - basket.y, z = p.z - basket.z
  if (Math.abs(x) > 0.6 || Math.abs(z) > 0.56 || Math.abs(y) > 0.49) return false
  const dx = Math.sin(rot.y) * Math.cos(rot.x), dz = Math.cos(rot.y) * Math.cos(rot.x)
  const dy = -Math.sin(rot.x)
  for (let i = -2; i <= 2; i++) {
    const d = 0.107 * i
    if (Math.abs(x + d * dx) <= 0.28 + radius && Math.abs(z + d * dz) <= 0.24 + radius &&
        y + d * dy >= -0.15 - radius && y + d * dy <= 0.12 + radius) return true
  }
  return false
}

/** Match the staggered rows in room.ts. */
function rackSlot(c: Config, index: number) {
  const row = Math.floor(index / 9) * 2 + Number(index % 9 >= 5)
  const col = (index % 9) - (row % 2 ? 4.5 : 0)
  return new V(
    c.width / 2 - 0.31,
    0.214 + row * 0.122,
    2 - c.depth + 0.556 + (col - 2) * 0.128,
  )
}

export function carriers(
  m: Material,
  s: Sauna,
  c: Config,
  cam: FreeCamera,
  grip: TransformNode,
  log: Mesh,
  sound: Sound,
  mark: (x: number, z: number) => number | void,
) {
  const pan = new Batch()
  pan.cyl(0, 0, 0, 0.12, 0.23, S.Steel, 1.28, 0.155, false)
  pan.cyl(0, -0.115, 0, 0.12, 0.012, S.Steel)
  for (const y of [-0.08, 0.092, 0.116])
    pan.cyl(0, y, 0, 0.142 + y * 0.15, 0.012, S.Brass, 1, 0.142 + y * 0.15, false)
  for (const side of [-1, 1])
    pan.box(side * 0.17, 0.045, 0, 0.085, 0.043, 0.078, S.Wood, 1.3, 0.01)
  const pot = pan.build('snow bucket', m)
  const pile = packedSnow(m, 'packed snow', 0.14, 0.098)
  const heap = pile.mesh
  const hand = packedSnow(m, 'handful of snow', 0.071, 0.066)
  hand.mesh.parent = grip
  hand.mesh.position.set(-0.049, 0.06, 0.016)
  const melting = ballSpots.map(() => ({
    ...packedSnow(m, 'melting snowball', 0.071, 0.066),
    from: V.Zero(),
  }))
  const fill = new Batch()
  fill.cyl(0, 0, 0, 0.145, 0.005, S.Water)
  const water = fill.build('meltwater', m)
  heap.parent = water.parent = pot
  const slats = new Batch()
  slats.box(0, -0.14, 0, 0.56, 0.026, 0.47)
  for (const side of [-1, 1]) {
    for (let j = 0; j < 5; j++) {
      const y = -0.1 + j * 0.048
      slats.box(0, y, side * 0.232, 0.55, 0.036, 0.017, S.Wood, 0.85 + j * 0.1)
      slats.box(side * 0.272, y, 0, 0.018, 0.036, 0.45, S.Wood, 1.22)
    }
    for (const z of [-0.21, 0.21])
      slats.box(side * 0.253, 0.016, z, 0.025, 0.35, 0.025, S.Steel)
    slats.rod(new V(side * 0.253, 0.19, -0.22), new V(side * 0.253, 0.19, 0.22), 0.021, S.Wood)
  }
  const basket = slats.build('birch basket', m)
  const sticks = Array.from({ length: s.basketSize }, (_, i) => {
    const piece = log.clone('basket wood', basket)
    piece.position.set(((i % 5) - 2) * 0.102, -0.081 + Math.floor(i / 5) * 0.079, 0)
    piece.rotation.set(0, 0, (i % 2) * pi)
    return piece
  })
  // Pool the short-lived meshes. Stacking commits inventory once at the start.
  const flights = sticks.map(() => {
    const mesh = log.clone('stacking wood', null)
    mesh.parent = null
    mesh.setEnabled(false)
    return { mesh, from: V.Zero(), to: V.Zero(), age: 1 }
  })
  const flakes = Array.from({ length: 24 }, () => {
    const mesh = heap.clone('snow clump', null)
    mesh.parent = null
    mesh.setEnabled(false)
    return { mesh, from: V.Zero(), age: 1, size: 0 }
  })
  let next = 0,
    pending = 0,
    last: V | undefined,
    scooping = false
  let stroke = 0,
    kick = 0,
    crunch = 0
  function snowTarget() {
    if (
      !s.outdoors ||
      s.swimming ||
      s.bathing ||
      s.pot.full ||
      s.pot.water ||
      s.pot.location !== 'held'
    )
      return
    const d = cam.getDirection(V.Forward()),
      eye = cam.position
    if (d.y > -0.28) return
    const land = yard(c.level)
    let t = -eye.y / d.y
    for (let i = 0; i < 3; i++)
      t = (ground(land, eye.x + d.x * t, eye.z + d.z * t) - eye.y) / d.y
    if (t <= 0 || t > 2.45) return
    const p = eye.add(d.scale(t))
    if (
      p.y < waterline ||
      !yardClear(land, p.x, p.z) ||
      (Math.abs(p.x) < c.width / 2 + 0.21 && p.z > 2 - c.depth - 2 && p.z < 2.2)
    )
      return
    return p
  }
  function scoop(p: V, amount: number) {
    const n = s.pot.collect(amount)
    if (!n) return
    stroke += n
    kick = Math.min(1, kick + n / 85)
    if (stroke >= 28 || s.pot.full) {
      const count = Math.min(12, Math.ceil(stroke / 12))
      const scoopedMl = stroke
      stroke = 0
      const peeHit = mark(p.x, p.z) || 0
      if (peeHit > 0.03) s.pot.infuseSnowPee(scoopedMl, peeHit)
      for (let i = 0; i < count; i++) {
        const f = flakes[next++ % flakes.length]
        f.age = -i * 0.01
        f.from
          .copyFrom(p)
          .addInPlaceFromFloats(Math.random() * 0.22 - 0.11, 0.04, Math.random() * 0.22 - 0.11)
        f.size = 0.08 + Math.random() * 0.22
      }
      if (crunch <= 0) {
        sound.burst(550, 0.18, 0.18)
        sound.burst(2450, 0.13, 0.09, 0.025)
        crunch = 0.14
      }
      if (s.pot.full) sound.tone(740, 0.32, 0.045, 0.16, false, 0.008, 990)
    }
  }
  function stop() {
    last = undefined
    scooping = false
  }
  return {
    snowTarget,
    scoop,
    stop,
    begin() {
      last = snowTarget()
      scooping = !!last
      return scooping
    },
    get scooping() {
      return scooping
    },
    get pending() {
      return pending
    },
    get kick() {
      return kick
    },
    reset() {
      stop()
      for (const f of [...flights, ...flakes]) {
        f.age = 1
        f.mesh.setEnabled(false)
      }
      pending = stroke = kick = 0
    },
    placeBall(slot: number) {
      const ball = melting[slot]
      hand.mesh.computeWorldMatrix(true)
      ball.from.copyFrom(hand.mesh.getAbsolutePosition())
      ball.tint(s.pot.balls[slot]!.mix)
    },
    stack(sources: Mesh[], count: number) {
      pending = count
      for (let i = 0; i < count; i++) {
        const f = flights[i],
          piece = sources[sources.length - 1 - i]
        piece.computeWorldMatrix(true)
        f.from.copyFrom(piece.getAbsolutePosition())
        f.to = rackSlot(c, s.rack - count + i)
        f.mesh.scaling.copyFrom(piece.scaling)
        f.age = -0.063 * i
        f.mesh.position.copyFrom(f.from)
        f.mesh.setEnabled(true)
      }
    },
    sticks,
    update(dt: number, holding: string, cover: number) {
      const state = s.pot
      const room = dimensions(c)
      const home = potSpot(room, state.location)
      hand.mesh.setEnabled(!!state.heldBall)
      if (state.heldBall) {
        hand.tint(state.heldBall.mix)
        hand.mesh.scaling.setAll(Math.cbrt(state.heldBall.amount / ballSize))
      }
      for (let i = 0; i < melting.length; i++) {
        const ball = state.balls[i], visual = melting[i], mesh = visual.mesh
        mesh.setEnabled(!!ball)
        if (!ball) continue
        const size = Math.cbrt(ball.amount / ballSize)
        mesh.scaling.set(size, size * (0.6 + 0.4 * size), size)
        mesh.position.set(room.sx + ballSpots[i].x, 1.122 + 0.059 * mesh.scaling.y, room.sz + ballSpots[i].z)
        if (ball.flight > 0) {
          const t = smooth(1 - ball.flight / placementTime)
          V.LerpToRef(visual.from, mesh.position, t, mesh.position)
          mesh.position.y += 0.52 * t * (1 - t)
        }
      }
      pot.parent = holding === 'pot' ? grip : null
      if (pot.parent) pot.position.set(-0.175, -0.05, 0)
      else pot.position.set(home.x, home.y, home.z)
      heap.setEnabled(state.snow > 0)
      if (state.snow) pile.tint(state.mix)
      water.setEnabled(state.water > 0)
      const level = state.volume / state.capacity
      water.position.y = -0.098 + (0.19 * state.water) / state.capacity
      water.scaling.x = water.scaling.z = 0.84 + level * 0.19
      heap.position.y = -0.088 + 0.185 * level
      heap.scaling.set(
        0.82 + 0.19 * level,
        Math.sqrt(state.snow / state.capacity),
        0.82 + 0.19 * level,
      )
      basket.parent = holding === 'basket' ? grip : null
      if (basket.parent) basket.position.set(-0.253, -0.19, 0)
      else {
        const p = basketSpot(c)
        basket.position.set(p.x, p.y, p.z)
      }
      for (let i = 0; i < sticks.length; i++) {
        sticks[i].setEnabled(i < s.basket.length)
        const size = s.basket[i]?.kindling ? 0.5 : 0.71
        sticks[i].scaling.set(size, size, 1)
      }
      for (const f of flights) {
        if (f.age >= 0.32) continue
        f.age += dt
        const t = clamp(f.age / 0.32)
        V.LerpToRef(f.from, f.to, t, f.mesh.position)
        f.mesh.position.y += 0.86 * t * (1 - t)
        f.mesh.rotation.set(0, (pi / 2) * t, pi * 2 * t)
        if (t >= 1) {
          f.mesh.setEnabled(false)
          pending--
          sound.burst(260 + pending * 31, 0.11, 0.16)
        }
      }
      kick *= Math.exp(-dt * 5)
      crunch -= dt
      if (scooping) {
        const p = snowTarget()
        if (!p || cover < 0.15 || !dt || s.incapacitated) stop()
        else {
          const travel = last ? Math.min(V.Distance(last, p), dt * 2.5) : 0
          scoop(p, 115 * dt + 230 * travel)
          last = p
        }
      }
      for (const f of flakes) {
        if (f.age >= 0.42) continue
        f.age += dt
        const t = clamp(f.age / 0.42)
        f.mesh.setEnabled(f.age >= 0 && t < 1)
        V.LerpToRef(f.from, pot.getAbsolutePosition(), t, f.mesh.position)
        f.mesh.position.y += 0.5 * 9.81 * 0.42 ** 2 * t * (1 - t) + 0.13 * t
        f.mesh.scaling.setAll(f.size * (1 - t ** 5))
        f.mesh.rotation.x = t * 9
      }
    },
  }
}
