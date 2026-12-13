import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import type { Material } from '@babylonjs/core/Materials/material'
import type { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import { Batch, V, Surface as S } from './geometry'
import {
  dimensions,
  clamp,
  smooth,
  type Config,
  type Sauna,
  type Action,
} from './model'
import type { Sound } from './audio'
import { ventSpot, shelfSpot, type Bottle } from './room'
import { ingredient, describe, type RGB } from './infusions'
import { DROPS } from './model'

export type Drop = { pos: V; vel: V; id: string; color: RGB }
const STEPS = [0, 0.25, 0.5, 0.75, 1]
const nextStep = (v: number) => STEPS.find((x) => x > v + 0.01) ?? 0
const pct = (v: number) => Math.round(v * 100) + '%'

function rig(m: Material, cam: FreeCamera) {
  const grip = new TransformNode('grip', m.getScene())
  grip.parent = cam
  const hand = new Batch(),
    skin = S.Skin
  hand.rod(
    new V(0.224, -0.255, -0.38),
    new V(0.053, -0.048, -0.04),
    0.079,
    S.Fabric,
    0.36,
    0.056,
  )
  hand.rod(
    new V(0.084, -0.085, -0.102),
    new V(0.056, -0.054, -0.057),
    0.061,
    S.Fabric,
    0.56,
    0.056,
  )
  hand.rod(
    new V(0.063, -0.059, -0.07),
    new V(0.022, -0.007, 0.003),
    0.047,
    skin,
    0.84,
    0.042,
  )
  hand.oval(0.021, -0.014, 0.002, 0.048, 0.045, 0.065, skin, 1, 0, 0.4)
  for (let i = 0; i < 4; i++) {
    const z = 0.037 - 0.024 * i,
      r = 0.0126 - i * 0.00066
    const a = new V(0.002, -0.033, z),
      b = new V(-0.026, -0.019, z),
      c = new V(-0.031, 0.008 - i * 0.002, z + 0.002)
    hand.rod(a, b, r, skin, 0.93, r)
    hand.oval(b.x, b.y, b.z, r, r, r, skin, 0.94)
    hand.rod(b, c, r, skin, 0.94, r * 0.86)
    hand.oval(c.x, c.y, c.z, r * 0.87, r * 0.87, r * 0.87, skin)
  }
  hand.rod(
    new V(0.035, 0.005, -0.047),
    new V(0.018, 0.034, 0.002),
    0.021,
    skin,
    1,
    0.016,
  )
  hand.rod(
    new V(0.018, 0.034, 0.002),
    new V(-0.012, 0.03, 0.021),
    0.016,
    skin,
    0.99,
    0.014,
  )
  hand.oval(-0.012, 0.03, 0.021, 0.014, 0.014, 0.014, skin)
  const arm = hand.build('right hand', m)
  arm.parent = grip
  const ladle = new Batch(),
    water = new Batch()
  ladle.rod(
    new V(0.038, -0.012, -0.093),
    new V(-0.131, 0.081, 0.328),
    0.023,
    S.Wood,
    1.18,
    0.016,
  )
  ladle.rod(
    new V(-0.102, 0.066, 0.26),
    new V(-0.145, 0.082, 0.347),
    0.019,
    S.Brass,
  )
  const cup = new Batch()
  cup.cyl(-0.165, 0.086, 0.402, 0.074, 0.091, S.Brass, 1, 0.105, false)
  cup.cyl(-0.165, 0.042, 0.402, 0.076, 0.008, S.Brass)
  cup.cyl(-0.165, 0.131, 0.402, 0.108, 0.008, S.Brass, 1, 0.109, false)
  water.cyl(0, 0, 0, 0.096, 0.003, S.Water)
  const bowl = ladle.build('held ladle', m),
    surface = water.build('carried water', m)
  const head = cup.build('ladle cup', m)
  head.setPivotPoint(new V(-0.165, 0.086, 0.402))
  head.rotation.x = -0.34
  head.parent = bowl
  bowl.parent = grip
  surface.parent = grip
  const wood = new Batch()
  wood.rod(
    new V(0, 0.038, -0.121),
    new V(-0.112, 0.067, 0.312),
    0.058,
    S.Bark,
    1,
    0.068,
    12,
    false,
  )
  for (const dir of [0, 1]) {
    const p = new V(-0.112 * dir, 0.038 + 0.029 * dir, -0.121 + 0.433 * dir)
    wood.rod(
      p,
      p.add(new V(0, 0, 0.002)),
      0.058 + 0.009 * dir,
      S.Wood,
      1,
      0.058 + 0.009 * dir,
      12,
    )
  }
  const log = wood.build('split log', m)
  log.parent = grip
  const match = new Batch()
  match.rod(new V(0, 0, 0), new V(-0.051, 0.075, 0.167), 0.005, S.Wood)
  match.oval(-0.051, 0.076, 0.168, 0.009, 0.012, 0.013, S.Glow, 1.7)
  const stick = match.build('match', m)
  stick.parent = grip
  grip.setEnabled(false)
  return { grip, bowl, surface, log, stick }
}
type Dropped = { mesh: Mesh; velocity: V; spin: number; rest: boolean }
export function createHands(
  cam: FreeCamera,
  m: Material,
  s: Sauna,
  c: Config,
  sound: Sound,
) {
  const { grip, bowl, surface, log, stick } = rig(m, cam)
  const dropped: Dropped[] = []
  const drops: Drop[] = []
  const reach = new V(0, 0, 0)
  let dosing = -1,
    released = 0,
    pour = 0
  let holding = '',
    active = false,
    age = 10,
    handTime = 0,
    lastYaw = 0,
    tilt = 0,
    tiltSpeed = 0,
    walking = 0,
    foot = 0,
    match = false
  let announce = (msg: string) => {},
    sit = (index: number) => {},
    getSeat = () => -1
  const recent = () =>
    s.pourAge < 2.2 || s.woodAge < 1.04 || s.refillAge < 1.5 || dosing >= 0
  const oil = () => (holding.startsWith('oil:') ? holding.slice(4) : '')
  const waterLevel = () => 0.49 + (0.238 * s.water) / 2000
  function wire(msg: typeof announce, seat: typeof sit, which: typeof getSeat) {
    announce = msg
    sit = seat
    getSeat = which
  }
  function release() {
    s.unscoop()
    holding = ''
    match = false
    dosing = -1
    grip.setEnabled(false)
  }
  function reset() {
    release()
    drops.length = 0
    reach.setAll(0)
    dropped.splice(0).forEach((o) => o.mesh.dispose())
    active = false
  }
  function setMode(on: boolean) {
    active = on
    lastYaw = cam.rotation.y
    if (!on) release()
  }
  function command(name: Action) {
    const msg = s.act(name, c)
    if (!msg) return
    if (
      ['Kindling lit', 'Birch log added', 'Filling bucket'].includes(msg) ||
      (name === 'pour' && s.pourAge === 0)
    )
      sound.cue(name, s)
    if (msg === 'Kindling lit') {
      match = true
      age = 0
    }
    if (msg === 'Birch log added' || (name === 'pour' && !s.loaded))
      holding = ''
    announce(msg)
  }
  function pickup(item: string) {
    holding = item
    match = false
    age = 0
    sound.burst(540, 0.29, 0.26)
  }
  function target() {
    const { w, rear, bx, bz, sx, sz, seats } = dimensions(c)
    const eye = cam.position,
      dir = cam.getDirection(V.Forward())
    type Hit = {
      text: string
      go: () => void
      score: number
      adjust?: (sign: number) => void
    }
    let selected: Hit | undefined
    const add = (
      x: number,
      y: number,
      z: number,
      r: number,
      text: string,
      go: () => void,
      range = 1.95,
      adjust?: (sign: number) => void,
    ) => {
      const d = new V(x, y, z).subtract(eye),
        dist = d.length(),
        along = V.Dot(d, dir)
      if (along < 0) return
      const score = V.Cross(dir, d).length() / r
      if (score > 1 || (selected && selected.score < score)) return
      selected =
        dist > range
          ? {
              text: 'Move closer · ' + text,
              go: () => announce('Walk a little closer'),
              score,
            }
          : { text, go, score, adjust }
    }
    const vent = ventSpot(c)
    const setVent = (v: number) => {
      c.vent = clamp(v)
      sound.burst(780, 0.2, 0.13)
      sound.tone(210, 0.12, 0.04, 0, false, 0.01, 160)
      announce('Ventilation · ' + pct(c.vent))
    }
    const setDraft = (v: number) => {
      c.draft = clamp(v, 0.05, 1)
      sound.burst(1250, 0.19, 0.16)
      sound.tone(320, 0.09, 0.05, 0, false, 0.005, 190)
      announce('Air intake · ' + pct(c.draft))
    }
    const controls = () => {
      add(
        vent.x,
        vent.y,
        vent.z,
        0.3,
        'Ventilation · ' +
          pct(c.vent) +
          (c.vent > 0.99 ? ' · close' : ' · open more'),
        () => setVent(nextStep(c.vent)),
        2.35,
        (sign) => setVent(Math.round((c.vent + sign * 0.05) * 20) / 20),
      )
      add(
        sx,
        0.262,
        sz - 0.49,
        0.2,
        'Air intake · ' + pct(c.draft),
        () => setDraft(c.draft >= 0.99 ? 0.25 : nextStep(c.draft)),
        2.1,
        (sign) => setDraft(Math.round((c.draft + sign * 0.05) * 20) / 20),
      )
    }
    const shelf = shelfSpot(c)
    if (getSeat() >= 0)
      return { text: 'Stand up', go: () => sit(-1) } as { text: string; go: () => void; adjust?: (sign: number) => void }
    const bottle = oil()
    if (bottle) {
      const name = ingredient(bottle)?.name ?? bottle
      add(
        bx,
        0.716,
        bz,
        0.33,
        s.water
          ? 'Add ' + DROPS + ' drops of ' + name
          : 'Fill the bucket before adding oil',
        () => (s.water ? startDose() : announce('The bucket is empty')),
        1.9,
      )
      add(shelf.x, shelf.y + 0.06, shelf.z, 0.42, 'Put back ' + name, putBack)
      add(sx, 1.09, sz, 0.5, 'Oils go in the bucket, not on the stones', () =>
        announce('Mix oils into the bucket water first'),
      )
      controls()
    } else if (holding === 'log')
      add(
        sx,
        0.57,
        sz - 0.41,
        0.64,
        s.lit ? 'Feed the fire' : 'Load the firebox',
        () => command('wood'),
        2.1,
      )
    else if (holding === 'water') {
      add(
        sx,
        1.09,
        sz,
        0.59,
        'Pour ' + s.loaded + ' ml',
        () => command('pour'),
        2.1,
      )
      add(bx, 0.71, bz, 0.33, 'Return water', release)
    } else if (!match) {
      for (const body of dropped) {
        const p = body.mesh.position
        add(p.x, p.y, p.z, 0.32, 'Pick up log', () => {
          body.mesh.dispose()
          dropped.splice(dropped.indexOf(body), 1)
          pickup('log')
        })
      }
      add(
        sx,
        0.58,
        sz - 0.35,
        0.55,
        s.lit
          ? 'Adjust draft · ' + Math.round(c.draft * 100) + '%'
          : s.fuel
            ? 'Strike a match'
            : 'Fetch a birch log',
        () => {
          if (!s.lit) command('light')
          else setDraft(c.draft >= 0.99 ? 0.25 : Math.min(1, c.draft + 0.25))
        },
        2.1,
        s.lit
          ? (sign) => setDraft(Math.round((c.draft + sign * 0.05) * 20) / 20)
          : undefined,
      )
      controls()
      for (const item of props?.bottles ?? []) {
        const p = item.home
        add(
          p.x,
          p.y,
          p.z,
          0.072,
          'Take ' + ingredient(item.id)?.name + ' oil',
          () => pickup('oil:' + item.id),
        )
      }
      add(w - 0.465, 0.49, rear + 0.556, 0.555, 'Take a birch log', () =>
        pickup('log'),
      )
      add(
        bx,
        0.716,
        bz,
        0.354,
        s.water
          ? 'Scoop ' +
              Math.min(c.dose, s.water) +
              ' ml' +
              (describe(s.bucketMix) ? ' · ' + describe(s.bucketMix) : '')
          : 'Fill bucket',
        () => {
          if (!s.water) return command('refill')
          s.scoop(c)
          pickup('water')
          sound.burst(1170, 0.52, 0.24)
          for (let i = 0; i < 7; i++)
            sound.tone(
              470 + i * 63,
              0.11,
              0.027,
              i * 0.046,
              false,
              0.01,
              760 + i * 86,
            )
        },
      )
      add(bx + 0.186, 1.23, bz + 0.051, 0.246, 'Refill bucket', () =>
        command('refill'),
      )
      for (const sign of [-1, 1])
        for (const z of [1.46, rear + 0.5])
          add(sign * (w - 0.2), 1.75, z, 0.38, 'Toggle lighting', () => {
            c.lamps = c.lamps > 0.1 ? 0.05 : 0.94
            sound.burst(2600, 0.09, 0.19)
          })
      seats.forEach((q, i) =>
        add(q.x, 0.84, q.z, 0.39, 'Sit on bench', () => sit(i)),
      )
    }
    return selected
  }
  function use() {
    if (!active || s.paused || recent() || match) return
    const hit = target()
    if (hit) hit.go()
    else
      announce(
        holding === 'log'
          ? 'Aim at the stove door'
          : holding === 'water'
            ? 'Aim at the hot stones'
            : oil()
              ? 'Aim at the bucket'
              : 'Look at the stove, vent, oils, bucket or bench',
      )
  }
  function adjust(sign: number) {
    if (!active || s.paused || !sign) return false
    const hit = target()
    if (!hit?.adjust) return false
    hit.adjust(sign)
    return true
  }
  function putBack() {
    const name = ingredient(oil())?.name
    release()
    sound.burst(2300, 0.06, 0.12)
    sound.tone(1900, 0.08, 0.03, 0.02, false, 0.003, 1700)
    announce(name + ' back on the shelf')
  }
  function startDose() {
    dosing = 0
    released = 0
    sound.tone(2600, 0.05, 0.02, 0, false, 0.002, 2200)
  }
  function drip(dt: number) {
    if (!drops.length) return
    const { bx, bz } = dimensions(c),
      level = waterLevel()
    for (const d of drops.slice()) {
      d.vel.y -= 9.81 * dt
      d.pos.addInPlace(d.vel.scale(dt))
      const r = Math.hypot(d.pos.x - bx, d.pos.z - bz)
      if (d.pos.y <= level && r < 0.19 && s.water > 0) {
        drops.splice(drops.indexOf(d), 1)
        s.dose(d.id)
        const hz = 1250 + Math.random() * 500
        sound.tone(hz, 0.11, 0.05, 0, false, 0.002, hz * 0.55)
        sound.burst(3400, 0.05, 0.03)
      } else if (r < 0.235 && r > 0.18 && d.pos.y < 0.77 && d.pos.y > 0.7) {
        // Hit the rim: bounce outwards and lose the drop.
        d.vel.set((d.pos.x - bx) * 4, 0.4, (d.pos.z - bz) * 4)
        d.pos.y = 0.77
      } else if (d.pos.y < 0.03) {
        drops.splice(drops.indexOf(d), 1)
        sound.tone(900, 0.04, 0.012, 0, false, 0.002, 600)
      }
    }
  }
  function toss() {
    if (s.paused || !holding) return
    if (oil()) {
      if (dosing < 0) putBack()
      return
    }
    if (holding === 'water') {
      release()
      sound.burst(1150, 0.38, 0.31)
      announce('Water returned')
      return
    }
    const mesh = log.clone('loose wood', null)
    mesh.parent = null
    mesh.setEnabled(true)
    const dir = cam.getDirection(V.Forward())
    mesh.position.copyFrom(cam.position.add(dir.scale(0.46)))
    mesh.rotation.set(0.26, cam.rotation.y, 0)
    if (dropped.length >= 8) dropped.shift()!.mesh.dispose()
    dropped.push({
      mesh,
      velocity: dir.scale(3.35).addInPlaceFromFloats(0, 1, 0),
      spin: 7,
      rest: false,
    })
    release()
    sound.burst(430, 0.163, 0.16)
  }
  function physics(dt: number) {
    if (!dropped.length) return
    const { w, rear, sx, sz, bx, bz } = dimensions(c)
    for (const body of dropped.slice()) {
      if (body.rest) continue
      const p = body.mesh.position,
        v = body.velocity
      v.y -= 9.81 * dt
      p.addInPlace(v.scale(dt))
      if (
        Math.abs(p.x - sx) < 0.31 &&
        Math.abs(p.y - 0.52) < 0.24 &&
        Math.abs(p.z - sz + 0.476) < 0.15 &&
        s.fuel <= 4 &&
        s.woodAge > 1.1
      ) {
        body.mesh.dispose()
        dropped.splice(dropped.indexOf(body), 1)
        command('wood')
        s.woodAge = 1.04
        announce('Perfect toss · +1 log')
        continue
      }
      const x = clamp(p.x, -w + 0.265, w - 0.265),
        z = clamp(p.z, rear + 0.29, 1.735)
      if (x !== p.x) {
        p.x = x
        v.x *= -0.39
      }
      if (z !== p.z) {
        p.z = z
        v.z *= -0.39
      }
      let floor = 0.052
      const solid = (
        cx: number,
        cz: number,
        hx: number,
        hz: number,
        top: number,
      ) => {
        const dx = p.x - cx,
          dz = p.z - cz
        if (Math.abs(dx) >= hx || Math.abs(dz) >= hz) return
        if (p.y - v.y * dt > top - 0.04) {
          floor = Math.max(floor, top)
          return
        }
        if (hx - Math.abs(dx) < hz - Math.abs(dz)) {
          p.x = cx + Math.sign(dx) * hx
          v.x *= -0.39
        } else {
          p.z = cz + Math.sign(dz) * hz
          v.z *= -0.39
        }
      }
      solid(sx, sz, 0.57, 0.53, 1.12)
      solid(bx, bz, 0.3, 0.3, 0.82)
      solid(w - 0.29, rear + 0.556, 0.3, 0.408, 0.89)
      solid(-w + 0.4, 0, 0.39, 10, 0.79)
      if (c.layout > 0) solid(-0.5, 1.61, w - 1.22, 0.39, 0.79)
      if (c.layout > 1) solid(-0.35, rear + 0.39, w - 1.02, 0.39, 0.79)
      if (p.x < -w + 1.14 || (c.layout > 0 && p.x < w - 1.7 && p.z > 0.81))
        floor = Math.max(floor, 0.408)
      body.mesh.rotation.x += dt * body.spin
      if (p.y < floor + 0.036) {
        p.y = floor + 0.036
        if (v.y < -1.08) {
          sound.burst(420, 0.193, Math.min(0.36, -v.y * 0.061))
          sound.tone(129, 0.11, 0.056, 0, false, 0.01, 68)
        }
        v.y *= -0.31
        v.x *= 0.8
        v.z *= 0.8
        body.spin *= 0.52
        body.mesh.rotation.x = 0
        body.mesh.rotation.z += dt * v.x * 3
        if (v.length() < 0.14) {
          body.rest = true
          body.mesh.rotation.z = 0
        }
      }
    }
  }
  type Props = { ladle: Mesh; bucket: Mesh; bottles: Bottle[] }
  let props: Props | undefined
  function update(dt: number, moving: boolean, current: Props) {
    props = current
    if (s.paused) dt = 0
    for (let left = dt; left > 0; left -= 1 / 100) {
      physics(Math.min(left, 0.01))
      drip(Math.min(left, 0.01))
    }
    const held = oil()
    for (const b of current.bottles) {
      if (b.id === held) {
        if (b.mesh.parent !== grip) b.mesh.parent = grip
        b.mesh.position.set(-0.016, -0.006, 0.004)
        b.mesh.rotation.set(0.95, 0, 0.05)
      } else if (b.mesh.parent) {
        b.mesh.parent = null
        b.mesh.position.copyFrom(b.home)
        b.mesh.rotation.setAll(0)
      }
    }
    if (!active) return
    age += dt
    handTime += dt
    foot -= dt
    walking += ((moving ? 1 : 0) - walking) * (1 - Math.exp(-dt * 12))
    if (moving && foot <= 0 && dt) {
      foot = 0.46
      sound.burst(192, 0.245, 0.21)
      sound.burst(860, 0.14, 0.037)
    }
    if (c.motion) cam.position.y += walking * Math.sin(handTime * 13.66) * 0.018
    if (match && age > 1.32) match = false
    const water = holding === 'water'
    props.ladle.setEnabled(!water)
    const enabled = !!holding || match
    grip.setEnabled(enabled)
    if (!enabled) return
    bowl.setEnabled(water)
    surface.setEnabled(water)
    log.setEnabled(holding === 'log')
    stick.setEnabled(match)
    const yaw = cam.rotation.y,
      delta = clamp(yaw - lastYaw, -0.25, 0.25)
    lastYaw = yaw
    tiltSpeed += delta * 1.64
    for (let left = dt; left > 0; left -= 0.01) {
      const step = Math.min(left, 0.01)
      tiltSpeed -= (tilt * 64 + tiltSpeed * 4.8) * step
      tilt += tiltSpeed * step
    }
    const bob = c.motion ? walking * 0.022 * Math.sin(handTime * 13.66) : 0
    const strike = match ? Math.sin(smooth(age / 1.3) * Math.PI) : 0
    // Oil: reach over the bucket, tip the bottle forward and let drops fall.
    pour = 0
    if (dosing >= 0 && held) {
      dosing += dt
      pour = smooth(dosing / 0.5) * (1 - smooth((dosing - 1.9) / 0.5))
      const bottle = current.bottles.find((b) => b.id === held)!
      const tip = bottle.tip.getAbsolutePosition()
      const { bx, bz } = dimensions(c)
      // Steer the dropper over the middle of the bucket.
      const err = new V(bx, waterLevel() + 0.2, bz).subtract(tip)
      const local = V.TransformNormal(
        err,
        cam.getWorldMatrix().clone().invert(),
      )
      reach.addInPlace(local.scale(Math.min(1, dt * 7) * pour))
      if (reach.length() > 1.5) reach.normalize().scaleInPlace(1.5)
      const times = [0.85, 1.12, 1.4]
      if (released < DROPS && dosing > times[released] && pour > 0.8) {
        drops.push({
          pos: tip.clone(),
          vel: new V(
            (Math.random() - 0.5) * 0.06,
            -0.12,
            (Math.random() - 0.5) * 0.06,
          ),
          id: held,
          color: ingredient(held)!.color,
        })
        released++
        tiltSpeed += 0.6
      }
      if (dosing > 2.45) {
        dosing = -1
        const blend = describe(s.bucketMix, true)
        if (blend) announce('Bucket · ' + blend)
      }
    } else reach.scaleInPlace(Math.exp(-dt * 5))
    grip.position.set(
      0.182 + 0.027 * Math.sin(handTime * 6.83) * walking - 0.26 * strike,
      -0.23 - 0.26 * (1 - smooth(age / 0.47)) + bob + 0.07 * strike,
      0.437 + 0.245 * strike,
    )
    grip.position.addInPlace(reach)
    grip.rotation.set(
      0.085 + bob * 2 + 1.35 * pour,
      -0.05,
      -tilt * 0.46 + 0.04 * Math.sin(dosing * 9) * pour,
    )
    surface.position.set(-0.165, 0.111 + (0.009 * s.loaded) / 350, 0.392)
    surface.rotation.set(-0.34 + bob * 2.7, 0, clamp(tilt * 1.4, -0.17, 0.17))
  }
  function prompt() {
    if (s.paused) return 'Paused'
    if (dosing >= 0) return 'Dripping ' + ingredient(oil())?.name + ' oil'
    if (recent() || match) return ''
    return (
      target()?.text ||
      (holding === 'log'
        ? 'Aim at the firebox'
        : holding === 'water'
          ? 'Aim at the stones'
          : oil()
            ? 'Aim at the bucket'
            : 'Look at an object')
    )
  }
  return {
    target,
    prompt,
    use,
    toss,
    update,
    wire,
    reset,
    setMode,
    adjust,
    drops,
    get active() {
      return active
    },
    get holding() {
      return holding
    },
  }
}


