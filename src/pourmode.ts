// Pour mode: near the stove, the mouse steers the held ladle over the stones
// and LMB tilts it. The stream is a pooled ballistic ribbon (ladle.ts) that
// lands on individual stones; each stone boils by its own heat (Sauna.grid).
// No per-frame allocations: every vector below is reused scratch.
import { Matrix } from '@babylonjs/core/Maths/math.vector'
import type { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import { V } from './geometry'
import { stoveLayout, clamp, type Config, type Sauna } from './model'
import type { Sound } from './audio'
import type { Effects } from './effects'
import {
  critStep,
  dampedStep,
  flowRate,
  heightSpeed,
  splitLook,
  StreamPool,
  SplashPool,
  HOVER_MIN,
  HOVER_MAX,
  HOVER_DEFAULT,
  PILE_HX,
  PILE_HZ,
  HIT_STONE,
  type Spring,
  type StreamWorld,
} from './ladle'

/** Metres on the stove plane per pixel of mouse motion. */
const M_PER_PX = 0.0008
const HOLD_MS = 180
/** Cup centre and rim in grip space (hands.ts rig). */
const CUP = new V(-0.165, 0.086, 0.402)
const RIM_R = 0.104,
  RIM_Y = 0.131

export type PourDeps = {
  cam: FreeCamera
  s: Sauna
  c: Config
  sound: Sound
  effects: Effects
  grip: TransformNode
  head: Mesh
  surface: Mesh
}

export function createPourMode(d: PourDeps) {
  const { cam, s, c, sound, effects, grip, head, surface } = d
  const pool = new StreamPool(128),
    splash = new SplashPool(48)
  const u: Spring = { x: 0, v: 0 },
    w: Spring = { x: 0, v: 0 },
    h: Spring = { x: HOVER_DEFAULT, v: 0 },
    roll: Spring = { x: 0, v: 0 },
    lean: Spring = { x: 0, v: 0 },
    tilt: Spring = { x: 0, v: 0 },
    slosh: Spring = { x: 0, v: 0 }
  let pm = 0,
    tu = 0,
    tw = 0,
    hover = HOVER_DEFAULT,
    pressedAt = -1,
    emitAcc = 0,
    offLook = 0,
    inside = false,
    flow = 0,
    hitTemp = 0,
    hitCount = 0,
    shake = 0,
    drip = -1,
    dripped = 0,
    lipValid = false,
    clock = 0,
    poured = 0,
    lastSteer = -10,
    voiced = false
  const lip = new V(),
    prevLip = new V(),
    lipVel = new V(),
    spillDir = new V(0, 0, 1),
    scratch = new V(),
    scratch2 = new V(),
    target = new V(),
    rot = new Matrix(),
    out = new Float32Array(4)
  const world: StreamWorld = {
    sx: 0,
    sz: 0,
    stoveHX: 0.5,
    stoveHZ: 0.45,
    stoveTop: 0.98,
    bx: 0,
    bz: 0,
    bucketR: 0.2,
    bucketTop: 0.72,
  }
  const rnd = Math.random
  const onHit = (
    kind: number,
    cell: number,
    ml: number,
    x: number,
    y: number,
    z: number,
    speed: number,
  ) => {
    if (ml > 0) s.pourHit(kind, cell, ml)
    let hot = false
    if (kind === HIT_STONE) {
      const T = s.grid.cellTemp(cell, s.stones)
      hitTemp += (T - hitTemp) * 0.3
      hot = T > 130
    }
    hitCount++
    if (rnd() < 0.55)
      splash.burst(x, y, z, speed, 1 + ((rnd() * 3) | 0), hot, rnd)
  }

  /** Where the eye ray crosses the stone plane, relative to the pile centre. */
  function lookPoint(sx: number, sz: number) {
    const f = cam.getDirection(V.Forward())
    if (f.y > -0.08) return false
    const t = (1.1 - cam.position.y) / f.y
    scratch.set(cam.position.x + f.x * t - sx, 1.1, cam.position.z + f.z * t - sz)
    return true
  }

  function wants() {
    if (!c.ladleSteer || s.paused || s.incapacitated || s.outdoors || s.loaded <= 0)
      return false
    const { sx, sz } = stoveLayout(c)
    const dist = Math.hypot(cam.position.x - sx, cam.position.z - sz)
    if (dist > (inside ? 1.8 : 1.55)) return false
    const sees =
      lookPoint(sx, sz) &&
      Math.abs(scratch.x) < PILE_HX + 0.25 &&
      Math.abs(scratch.z) < PILE_HZ + 0.25
    if (!inside) {
      if (!sees) return false
      // Start where the player looks, so the ladle glides to the gaze.
      tu = clamp(scratch.x, -PILE_HX, PILE_HX)
      tw = clamp(scratch.z, -PILE_HZ, PILE_HZ)
      u.x = tu
      w.x = tw
      u.v = w.v = 0
      return true
    }
    // Hysteresis: only leave after looking well away for a moment.
    const f = cam.getDirection(V.Forward())
    scratch2.set(sx + u.x - cam.position.x, 1.1 - cam.position.y, sz + w.x - cam.position.z)
    const ang = Math.acos(clamp(V.Dot(f, scratch2.normalize()), -1, 1))
    return ang < 0.61 || offLook < 0.4
  }

  function step(dt: number, holdingWater: boolean, active: boolean) {
    clock += dt
    const { sx, sz, bx, bz } = stoveLayout(c)
    world.sx = sx
    world.sz = sz
    world.bx = bx
    world.bz = bz
    // Keep hovering through the drip tail so the empty cup never sweeps through the stones.
    // Hover alone never captures mouse look. A short press stays entirely
    // on the scripted path, even if the renderer skips frames.
    if (!active || !holdingWater || !c.ladleSteer || s.paused || s.incapacitated || !s.loaded)
      pressedAt = -1
    if (!holdingWater || !active) drip = -1
    const held = pressedAt >= 0 && performance.now() - pressedAt >= HOLD_MS
    const want = active && holdingWater && (drip >= 0 || (held && wants()))
    if (inside && want && drip < 0) {
      const f = cam.getDirection(V.Forward())
      scratch2.set(sx + u.x - cam.position.x, 1.1 - cam.position.y, sz + w.x - cam.position.z)
      const ang = Math.acos(clamp(V.Dot(f, scratch2.normalize()), -1, 1))
      offLook = ang > 0.61 ? offLook + dt : 0
    } else offLook = 0
    inside = want
    if (held && !want) pressedAt = -1
    pm += ((want ? 1 : 0) - pm) * (1 - Math.exp(-10 * dt))
    // Drip tail after the ladle empties during a steered pour.
    let finished = false
    if (drip >= 0) {
      drip += dt
      const times = [0.18, 0.4, 0.75, 1.2]
      if (dripped < 4 && drip > times[dripped] && lipValid) {
        // Cosmetic drops. All water has already been charged to the ladle.
        pool.emit(lip.x, lip.y, lip.z, 0, -0.05, 0, 0, true)
        dripped++
      }
      if (drip > 1.3) {
        drip = -1
        finished = true
      }
    }
    if (pm < 0.001 && !pool.alive && !splash.alive && drip < 0 && clock - lastSteer > 2.5) {
      if (voiced) sound.updateLadle(0, 0, 0, dt)
      voiced = false
      flow = 0
      hitCount = 0
      tilt.x = tilt.v = 0
      return finished
    }
    // Rubber-band the target back inside the pile, hard cap at 1.15.
    const r = Math.max(Math.abs(tu) / PILE_HX, Math.abs(tw) / PILE_HZ)
    if (r > 1) {
      const k = (1 - 1 / r) * (1 - Math.exp(-8 * dt))
      tu -= tu * k
      tw -= tw * k
    }
    // Drunk hands wander: slow noise on the target.
    const impair = s.impairControl
    const nu = 0.03 * impair * Math.sin(clock * 4.4) + 0.015 * impair * Math.sin(clock * 9.1 + 1)
    const nw = 0.03 * impair * Math.cos(clock * 3.7 + 2)
    critStep(u, tu + nu, 16, dt)
    critStep(w, tw + nw, 16, dt)
    critStep(h, hover, 10, dt)
    // Tilt toward the motion, in the camera's right/forward frame.
    const yaw = cam.rotation.y,
      rx = Math.cos(yaw),
      rz = -Math.sin(yaw),
      fx = Math.sin(yaw),
      fz = Math.cos(yaw)
    critStep(roll, clamp(-0.55 * (u.v * rx + w.v * rz), -0.3, 0.3), 12, dt)
    critStep(lean, clamp(0.4 * (u.v * fx + w.v * fz), -0.22, 0.22), 12, dt)
    const tipping = inside && held && pm > 0.6 && s.loaded > 0
    dampedStep(tilt, tipping ? 1 : 0, 10, 0.7, dt)
    dampedStep(slosh, clamp(-(u.v * rx + w.v * rz) * 0.6, -0.3, 0.3), 14, 0.35, dt)
    // Emission at 90 Hz (30 Hz glugs at low flow), interpolated along the lip.
    const rate = heightSpeed(h.x) * c.ladlePourSpeed
    const Q = tipping ? flowRate(clamp(tilt.x, 0, 1.2), s.loaded, c.dose, rate) : 0
    flow = Q
    if (Q > 0 && lipValid) {
      const glug = Q < 20,
        hz = glug ? 30 : 90
      emitAcc += dt * hz
      let n = 0
      const total = Math.floor(emitAcc)
      while (emitAcc >= 1) {
        emitAcc--
        n++
        if (glug && rnd() < 0.35) continue
        const ml = s.pourFrom(Q / hz)
        if (ml <= 0) break
        poured += ml
        lastSteer = clock
        const f = total > 0 ? n / total : 1
        const px = prevLip.x + (lip.x - prevLip.x) * f,
          py = prevLip.y + (lip.y - prevLip.y) * f,
          pz = prevLip.z + (lip.z - prevLip.z) * f
        const sp = 0.25 + 0.55 * clamp(tilt.x)
        pool.emit(
          px,
          py,
          pz,
          0.85 * lipVel.x + spillDir.x * sp + (rnd() - 0.5) * 0.03,
          0.85 * lipVel.y + spillDir.y * sp * 0.4 + (rnd() - 0.5) * 0.03,
          0.85 * lipVel.z + spillDir.z * sp + (rnd() - 0.5) * 0.03,
          ml,
          glug,
        )
        if (s.loaded <= 0) {
          drip = 0
          dripped = 0
          pressedAt = -1
          break
        }
      }
    } else emitAcc = 0
    // Water left in the air after the ladle emptied still counts.
    pool.step(dt, s.grid, world, onHit)
    splash.step(dt)
    // Only the steered stream drives this voice; scripted pours keep their cue.
    const boil = clock - lastSteer < 2.5 ? s.grid.boilRate : 0
    sound.updateLadle(Q, boil, hitCount ? hitTemp : 0, dt)
    voiced = true
    hitCount = 0
    if (boil > 20) shake = Math.max(shake, clamp(boil / 150))
    shake *= Math.exp(-dt / 0.25)
    return finished
  }

  /** Pose the cup over the stones; call after the hand pose is set. */
  function pose(handTime: number, dt: number) {
    if (pm < 0.001) {
      head.rotation.x = -0.34
      head.rotation.z = 0
      surface.scaling.set(1, 1, 1)
      lipValid = false
      return
    }
    const { sx, sz } = stoveLayout(c)
    // Target cup centre in world space, then into camera (grip parent) space.
    const buzz = shake * 0.002 * Math.sin(handTime * 113) * (c.motion ? c.fxShake : 0)
    // Aim the pouring lip (not the cup centre) at the target point.
    const lead = RIM_R * clamp(tilt.x) * 0.9
    target.set(sx + u.x + buzz - spillDir.x * lead, 1.1 + h.x + 0.04, sz + w.x - spillDir.z * lead)
    V.TransformCoordinatesToRef(target, cam.getViewMatrix(), scratch)
    // Pour pose: hand turned so the cup hangs level over the stones.
    const rx0 = grip.rotation.x,
      ry0 = grip.rotation.y,
      rz0 = grip.rotation.z
    const ax = 0.25 + lean.x,
      ay = -0.05,
      az = roll.x
    grip.rotation.set(rx0 + (ax - rx0) * pm, ry0 + (ay - ry0) * pm, rz0 + (az - rz0) * pm)
    Matrix.RotationYawPitchRollToRef(grip.rotation.y, grip.rotation.x, grip.rotation.z, rot)
    V.TransformCoordinatesToRef(CUP, rot, scratch2)
    const gx = scratch.x - scratch2.x,
      gy = scratch.y - scratch2.y,
      gz = scratch.z - scratch2.z
    grip.position.set(
      grip.position.x + (gx - grip.position.x) * pm,
      grip.position.y + (gy - grip.position.y) * pm,
      grip.position.z + (gz - grip.position.z) * pm,
    )
    // Tip the cup forward on its pivot; higher pour height tips slightly deeper.
    const extraTilt = clamp((heightSpeed(h.x) - 0.75) / 0.75) * 0.14
    head.rotation.x = -0.34 - (1.2 + extraTilt) * clamp(tilt.x, -0.2, 1.2) * pm
    head.rotation.z = slosh.x * 0.3 * pm
    const fill = clamp(s.loaded / Math.max(1, c.dose))
    surface.setEnabled(fill > 0.02 && tilt.x < 0.55)
    surface.scaling.set(0.4 + 0.6 * fill, 1, 0.4 + 0.6 * fill)
    // Lip = lowest rim point in world space; spill direction = cup centre → lip.
    head.computeWorldMatrix(true)
    const m = head.getWorldMatrix()
    let low = Infinity
    prevLip.copyFrom(lip)
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      scratch.set(CUP.x + Math.cos(a) * RIM_R, RIM_Y, CUP.z + Math.sin(a) * RIM_R)
      V.TransformCoordinatesToRef(scratch, m, scratch2)
      if (scratch2.y < low) {
        low = scratch2.y
        lip.copyFrom(scratch2)
      }
    }
    scratch.set(CUP.x, RIM_Y, CUP.z)
    V.TransformCoordinatesToRef(scratch, m, scratch2)
    spillDir.set(lip.x - scratch2.x, 0, lip.z - scratch2.z)
    if (spillDir.lengthSquared() > 1e-8) spillDir.normalize()
    if (!lipValid || dt <= 0) {
      prevLip.copyFrom(lip)
      lipVel.set(0, 0, 0)
    } else
      lipVel.set(
        clamp((lip.x - prevLip.x) / dt, -3, 3),
        clamp((lip.y - prevLip.y) / dt, -3, 3),
        clamp((lip.z - prevLip.z) / dt, -3, 3),
      )
    lipValid = true
  }

  /**
   * Split a pointer-lock mouse delta: the ladle takes motion over the pile,
   * the camera gets the rest. Returns the pixels left for the camera.
   */
  function look(mx: number, my: number, scale: number): [number, number] {
    if (!inside || pressedAt < 0 || !c.ladleSteer || pm < 0.05) return [mx, my]
    const k = M_PER_PX * c.ladleSens * scale
    const du = mx * k,
      dv = -my * k
    const yaw = cam.rotation.y,
      rx = Math.cos(yaw),
      rz = -Math.sin(yaw),
      fx = Math.sin(yaw),
      fz = Math.cos(yaw)
    const dx = (du * rx + dv * fx) * pm,
      dz = (du * rz + dv * fz) * pm
    splitLook(tu, tw, dx, dz, out)
    tu = clamp(tu + out[0], -PILE_HX * 1.05, PILE_HX * 1.05)
    tw = clamp(tw + out[1], -PILE_HZ * 1.05, PILE_HZ * 1.05)
    // Camera keeps whatever the ladle did not take (and all of it while blending in).
    const cu = out[2] * rx + out[3] * rz + du * (1 - pm),
      cv = out[2] * fx + out[3] * fz + dv * (1 - pm)
    return [cu / k, -cv / k]
  }

  /** Draw stream parcels, ribbon midpoints and splash beads. */
  function draw(
    add: (x: number, y: number, z: number, r: number, h: number, type: number, opacity: number) => void,
  ) {
    const ribbon = c.steamQuality >= 1
    const r0 = 0.0035 + 0.007 * Math.sqrt(Math.min(1.4, flow / 98))
    for (let i = 0; i < pool.n; i++) {
      if (!pool.flags[i]) continue
      const v = Math.hypot(pool.vx[i], pool.vy[i], pool.vz[i])
      const drop = pool.flags[i] === 3
      const r = drop ? 0.006 : Math.max(0.0035, r0 * Math.sqrt(0.6 / Math.max(0.6, v)))
      add(pool.x[i], pool.y[i], pool.z[i], r, r + (drop ? 0.004 : 0.006), -1, drop ? 0.85 : 0.7)
      if (ribbon && !drop) {
        // Fill the gap to the previous parcel so the stream reads continuous.
        const j = (i + pool.n - 1) % pool.n
        if (pool.flags[j] === 1 && Math.abs(pool.born[i] - pool.born[j]) < 1.5 / 90) {
          const gx = pool.x[j] - pool.x[i],
            gy = pool.y[j] - pool.y[i],
            gz = pool.z[j] - pool.z[i]
          const n = Math.min(4, Math.floor(Math.hypot(gx, gy, gz) / (r * 1.3)))
          for (let k = 1; k <= n; k++) {
            const f = k / (n + 1)
            add(pool.x[i] + gx * f, pool.y[i] + gy * f, pool.z[i] + gz * f, r, r + 0.006, -1, 0.62)
          }
        }
      }
    }
    for (let i = 0; i < splash.n; i++) {
      if (splash.life[i] <= 0) continue
      add(splash.x[i], splash.y[i], splash.z[i], 0.005, 0.008, splash.hot[i] ? -6 : -1, splash.hot[i] ? 0.5 : 0.85)
    }
  }

  return {
    get aimX() { return s.grid.cx + u.x },
    get aimZ() { return s.grid.cz + w.x },
    get aimHeat() {
      return inside ? clamp((s.stoneTempAt(this.aimX, this.aimZ) - 110) / 140) : 0
    },
    step,
    pose,
    look,
    draw,
    canSteer: wants,
    press(time: number) {
      if (!wants()) return false
      pressedAt = time
      return true
    },
    /** A release can be a tap only if the press was never cancelled or steered. */
    release(time: number) {
      const tap = pressedAt >= 0 && time - pressedAt < HOLD_MS && !inside
      pressedAt = -1
      inside = false
      return tap
    },
    /** Wheel adjusts hover height (and pour speed) while pouring or aiming at the stones. */
    adjust(sign: number, holdingWater = false) {
      if (!((inside && pressedAt >= 0) || (holdingWater && wants()))) return false
      hover = clamp(hover + sign * 0.03, HOVER_MIN, HOVER_MAX)
      return true
    },
    /** E / quick pour or leaving the stove ends any steered pour. */
    cancel() {
      pressedAt = -1
      inside = false
    },
    get active() {
      return inside
    },
    get blend() {
      return pm
    },
    get flowing() {
      return flow > 0
    },
    get poured() {
      return poured
    },
    get hover() {
      return hover
    },
    get heightRatio() {
      return clamp((hover - HOVER_MIN) / (HOVER_MAX - HOVER_MIN))
    },
    get speedScale() {
      return heightSpeed(hover) * c.ladlePourSpeed
    },
    get flowRate() {
      return flow
    },
  }
}
