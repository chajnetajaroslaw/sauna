// Cartoon vomit: ballistic parcels like PeeSystem, with chunks that bounce and
// splash, sizzling steam on hot stones and stains handed back to the caller.
// Pure (no Babylon); surfaces come from surfaces.ts.
import { clamp, sky, type Config, type Sauna } from './model.ts'
import { classifySurface, surfaceCtx, type Surface } from './surfaces.ts'

export type VomitParcel = {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  age: number
  life: number
  radius: number
  seed: number
  chunk: boolean
  /** 0..1: beige, ale-yellow, pale green. */
  hue: number
  /** Share of the whole event this parcel carries (all parcels sum to about 1). */
  amount: number
  bounced: boolean
  id: number
}
export type VomitSplash = {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  age: number
  life: number
  size: number
  hue: number
}
export type VomitWisp = {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  age: number
  life: number
  size: number
  grow: number
  density: number
}
export type VomitStain = {
  x: number
  y: number
  z: number
  amount: number
  radius: number
  surface: Surface
  indoors: boolean
}
export type VomitStepResult = {
  active: boolean
  manual: boolean
  heaving: boolean
  heaveStarted: boolean
  stoneAmount: number
  bucketAmount: number
  stains: VomitStain[]
  /** Surface of the biggest landing this frame, for the splat sound. */
  splat: Surface
  finished: boolean
  /** True on the frame the stomach ran completely empty and stopped vomiting. */
  emptied: boolean
  /** True when trying to heave on an empty stomach. */
  dryHeave: boolean
}

export const MAX_PARCELS = 140
export const MAX_SPLASHES = 90
export const MAX_WISPS = 60
/** Heave pulses: start times (s) and width. */
export const HEAVES = [0, 0.42, 0.85]
export const PULSE = 0.28
/** Period between rhythmic heaves when manual puking is toggled on (s). */
export const MANUAL_CYCLE = 0.52
const EXPECTED = 90

export class VomitSystem {
  parcels: VomitParcel[] = []
  splashes: VomitSplash[] = []
  wisps: VomitWisp[] = []
  /** Seconds since start(), -1 when idle. */
  t = -1
  /** True while manual puking is toggled on via key. */
  manual = false
  power = 0
  emitted = 0
  private emitAcc = 0
  private nextId = 1
  private seed = 4242
  private wispAcc = 0
  private beer = 0
  private manualT = 0
  private lastHeaveIdx = -1

  constructor(seed = 4242) {
    this.seed = seed
  }
  private rand() {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0
    return this.seed / 4294967296
  }
  get active() {
    return this.t >= 0 || this.manual
  }
  reset() {
    this.parcels = []
    this.splashes = []
    this.wisps = []
    this.t = -1
    this.manual = false
    this.manualT = 0
    this.lastHeaveIdx = -1
    this.emitAcc = 0
    this.emitted = 0
  }
  /** Stop emitting new parcels while letting in-flight ones finish landing. */
  stop() {
    this.manual = false
    this.t = -1
    this.lastHeaveIdx = -1
  }
  /** Begin a finite 3-heave vomit of strength 0..1. `beerLean` 0..1 pushes the hue toward ale yellow. */
  start(power: number, beerLean = 0) {
    this.manual = false
    this.t = 0
    this.lastHeaveIdx = -1
    this.power = clamp(power, 0.2, 1.25)
    this.emitAcc = 0
    this.emitted = 0
    this.beer = clamp(beerLean)
  }
  /** Toggle or set continuous manual puking (stops cleanly when toggled off). */
  setManual(on: boolean, power = 0.75, beerLean = 0): boolean {
    if (!on) {
      this.stop()
      return false
    }
    this.manual = true
    this.t = -1
    this.manualT = 0
    this.lastHeaveIdx = -1
    this.power = clamp(power, 0.2, 1.25)
    this.emitAcc = 0
    this.beer = clamp(beerLean)
    return true
  }
  toggleManual(power = 0.75, beerLean = 0): boolean {
    return this.setManual(!this.manual, power, beerLean)
  }

  step(
    dt: number,
    c: Config,
    s: Sauna,
    eye: { x: number; y: number; z: number },
    forward: { x: number; y: number; z: number },
    playerVel: { x: number; z: number },
    snowCover: number,
  ): VomitStepResult {
    const res: VomitStepResult = {
      active: this.active || this.parcels.length > 0,
      manual: this.manual,
      heaving: false,
      heaveStarted: false,
      stoneAmount: 0,
      bucketAmount: 0,
      stains: [],
      splat: '',
      finished: false,
      emptied: false,
      dryHeave: false,
    }
    if (dt <= 0 || s.paused) return res
    if (this.manual && (!c.manualVomit || s.incapacitated || s.diving)) {
      this.stop()
      res.manual = false
    }
    const limited = c.vomitStomachLimit
    if (this.manual) {
      if (limited && s.stomachFill <= 0.015) {
        this.stop()
        res.manual = false
        res.emptied = true
        res.dryHeave = true
      } else {
        const idx = Math.floor(this.manualT / MANUAL_CYCLE)
        const u = (this.manualT % MANUAL_CYCLE) / PULSE
        const pulse = u >= 0 && u <= 1 ? Math.max(0, Math.sin(Math.PI * u)) : 0
        res.heaving = pulse > 0
        if (pulse > 0) {
          if (idx !== this.lastHeaveIdx) {
            this.lastHeaveIdx = idx
            res.heaveStarted = true
          }
          const emittedNow = this.emit(dt, pulse, eye, forward, playerVel, limited ? s : undefined)
          if (limited && emittedNow >= 0 && s.stomachFill <= 0.015) {
            this.stop()
            res.manual = false
            res.emptied = true
          }
        }
        this.manualT += dt
      }
    } else if (this.t >= 0) {
      const pulse = this.pulseAt(this.t)
      res.heaving = pulse > 0
      if (pulse > 0) {
        const idx = HEAVES.findIndex((k) => this.t >= k && this.t <= k + PULSE)
        if (idx >= 0 && idx !== this.lastHeaveIdx) {
          this.lastHeaveIdx = idx
          res.heaveStarted = true
        }
        if (limited && s.stomachFill <= 0.015) {
          res.dryHeave = res.heaveStarted
        } else {
          this.emit(dt, pulse, eye, forward, playerVel, limited ? s : undefined)
          if (limited && s.stomachFill <= 0.015) res.emptied = true
        }
      }
      this.t += dt
      if (this.t > HEAVES[HEAVES.length - 1] + PULSE + 0.05) {
        this.t = -1
        this.lastHeaveIdx = -1
        res.finished = true
      }
    }

    const surf = surfaceCtx(c, snowCover)
    const { outdoor } = sky(c)
    const windX = s.outdoors ? 0.24 : 0,
      windZ = s.outdoors ? 0.08 : 0
    const keep: VomitParcel[] = []
    let biggest = 0
    for (const p of this.parcels) {
      p.age += dt
      if (p.age >= p.life) continue
      const prevY = p.y
      p.vy -= 9.81 * dt
      const drag = Math.exp(-dt * (p.chunk ? 0.55 : 0.32))
      p.vx = p.vx * drag + windX * dt
      p.vz = p.vz * drag + windZ * dt
      const nx = p.x + p.vx * dt,
        ny = p.y + p.vy * dt,
        nz = p.z + p.vz * dt
      const { hit, y: hy, inCabin } = classifySurface(c, s, nx, ny, nz, prevY, snowCover, surf)
      if (!hit) {
        p.x = nx
        p.y = ny
        p.z = nz
        keep.push(p)
        continue
      }
      const hard = hit === 'wood' || hit === 'ground' || hit === 'stones' || hit === 'tubStove'
      if (p.chunk && hard && !p.bounced) {
        // One lively bounce with a few droplets, then it comes to rest.
        p.bounced = true
        p.vy = Math.abs(p.vy) * 0.18
        p.vx *= 0.5
        p.vz *= 0.5
        p.x = nx
        p.y = hy + 0.01
        p.z = nz
        this.splash(nx, hy, nz, p.hue, 3 + Math.floor(this.rand() * 4), p.radius)
        keep.push(p)
        continue
      }
      this.splash(nx, hy, nz, p.hue, p.chunk ? 3 : 1, p.radius)
      if (p.amount * (p.chunk ? 3 : 1) > biggest) {
        biggest = p.amount * (p.chunk ? 3 : 1)
        res.splat = hit
      }
      if (hit === 'stones') {
        res.stoneAmount += p.amount
        this.steam(nx, hy, nz, s.stones, 'stones')
      } else if (hit === 'bucket') res.bucketAmount += p.amount
      else if (hit === 'tubStove') this.steam(nx, hy, nz, s.tubHeat * 160, 'tub')
      else if (hit === 'snow' && outdoor < 6) this.steam(nx, hy, nz, 0, 'snow')
      if (hit === 'wood' || hit === 'snow' || hit === 'ground')
        res.stains.push({
          x: nx,
          y: hy,
          z: nz,
          amount: p.amount,
          radius: p.chunk ? 0.07 + p.radius : 0.035,
          surface: hit,
          indoors: inCabin,
        })
    }
    this.parcels = keep

    if (res.stoneAmount > 0) s.vomitOnStones(res.stoneAmount, c)
    if (res.bucketAmount > 0) s.vomitInBucket(res.bucketAmount)
    let indoor = 0
    for (const st of res.stains) if (st.indoors) indoor += st.amount
    if (indoor > 0) s.vomitIndoors(indoor, c)

    const sp: VomitSplash[] = []
    for (const q of this.splashes) {
      q.age += dt
      if (q.age >= q.life) continue
      q.vy -= 9.81 * dt
      q.x += q.vx * dt
      q.y += q.vy * dt
      q.z += q.vz * dt
      sp.push(q)
    }
    this.splashes = sp
    const wp: VomitWisp[] = []
    for (const w of this.wisps) {
      w.age += dt
      if (w.age >= w.life) continue
      w.vx *= Math.exp(-dt * 1.6)
      w.vz *= Math.exp(-dt * 1.6)
      w.x += w.vx * dt
      w.y += w.vy * dt
      w.z += w.vz * dt
      wp.push(w)
    }
    this.wisps = wp
    res.active = this.active || this.parcels.length > 0
    res.manual = this.manual
    return res
  }

  /** Envelope of the three heaves at time t (0 outside a pulse). */
  pulseAt(t: number) {
    for (const k of HEAVES) {
      const u = (t - k) / PULSE
      if (u >= 0 && u <= 1) return Math.max(0, Math.sin(Math.PI * u))
    }
    return 0
  }

  private emit(
    dt: number,
    pulse: number,
    eye: { x: number; y: number; z: number },
    forward: { x: number; y: number; z: number },
    playerVel: { x: number; z: number },
    drainFrom?: Sauna,
  ) {
    const hLen = Math.hypot(forward.x, forward.z) || 1
    const hx = forward.x / hLen,
      hz = forward.z / hLen
    // Look direction pitched down half a radian, whatever the player looks at.
    const rawPitch = Math.asin(clamp(forward.y, -0.98, 0.98))
    const pitch = clamp(rawPitch - 0.5, -1.2, 0.2)
    const cp = Math.cos(pitch),
      sp = Math.sin(pitch)
    this.emitAcc += dt * (90 + 140 * clamp(this.power, 0, 1)) * pulse
    const count = Math.min(14, Math.floor(this.emitAcc))
    this.emitAcc -= count
    const ox = eye.x + hx * 0.14,
      oy = eye.y - 0.06,
      oz = eye.z + hz * 0.14
    let spawned = 0
    for (let i = 0; i < count; i++) {
      if (this.parcels.length >= MAX_PARCELS) break
      if (drainFrom) {
        if (drainFrom.stomachFill <= 0.015) break
        drainFrom.drainStomach(0.0068)
      }
      const chunk = this.rand() < 0.3
      const cone = 0.32
      const ax = (this.rand() - 0.5) * 2 * cone,
        ay = (this.rand() - 0.5) * 2 * cone * 0.7
      let dx = hx * cp - hz * ax,
        dy = sp + ay,
        dz = hz * cp + hx * ax
      const l = Math.hypot(dx, dy, dz) || 1
      dx /= l
      dy /= l
      dz /= l
      const speed = (1.2 + this.rand() * 2) * (chunk ? 0.8 : 1) * (0.7 + 0.3 * this.power)
      const sub = this.rand() * dt
      this.parcels.push({
        x: ox + dx * speed * sub,
        y: oy + dy * speed * sub,
        z: oz + dz * speed * sub,
        vx: dx * speed + playerVel.x * 0.6,
        vy: dy * speed,
        vz: dz * speed + playerVel.z * 0.6,
        age: 0,
        life: 2.6,
        radius: chunk ? 0.02 + this.rand() * 0.02 : 0.007 + this.rand() * 0.007,
        seed: this.rand() * 20,
        chunk,
        hue: clamp(0.2 + this.rand() * 0.55 - this.beer * 0.35),
        amount: 1 / EXPECTED,
        bounced: false,
        id: this.nextId++,
      })
      this.emitted += 1 / EXPECTED
      spawned++
    }
    return spawned
  }

  private splash(x: number, y: number, z: number, hue: number, n: number, radius: number) {
    for (let i = 0; i < n && this.splashes.length < MAX_SPLASHES; i++) {
      const th = this.rand() * Math.PI * 2,
        spd = 0.3 + this.rand() * 0.6
      this.splashes.push({
        x,
        y: y + 0.01,
        z,
        vx: Math.cos(th) * spd,
        vy: 0.6 + this.rand() * 0.8,
        vz: Math.sin(th) * spd,
        age: 0,
        life: 0.22 + this.rand() * 0.2,
        size: radius * (0.45 + this.rand() * 0.4),
        hue,
      })
    }
  }

  private steam(x: number, y: number, z: number, heat: number, kind: 'stones' | 'tub' | 'snow') {
    if (this.wisps.length >= MAX_WISPS) return
    this.wispAcc += 1
    if (this.wispAcc < (kind === 'stones' ? 2 : 4)) return
    this.wispAcc = 0
    const hot = kind === 'stones' ? clamp((heat - 80) / 85, 0.15, 1.35) : kind === 'tub' ? clamp(heat / 160, 0.2, 1) : 0.3
    if (kind === 'stones' && heat <= 82) return
    this.wisps.push({
      x: x + (this.rand() - 0.5) * 0.08,
      y: y + 0.04,
      z: z + (this.rand() - 0.5) * 0.08,
      vx: (this.rand() - 0.5) * 0.3,
      vy: 0.35 + 0.5 * hot + this.rand() * 0.2,
      vz: (this.rand() - 0.5) * 0.3,
      age: 0,
      life: 1.4 + this.rand() * 1.2,
      size: 0.05 + 0.04 * hot,
      grow: 0.28 + 0.2 * hot,
      density: 0.3 + 0.2 * hot,
    })
  }
}
