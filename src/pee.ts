import { clamp, dimensions, sky, type Config, type Sauna } from './model.ts'
import { ground, waterline, yard } from './levels.ts'

export type PeeSurface =
  | ''
  | 'snow'
  | 'stones'
  | 'bucket'
  | 'water'
  | 'wood'
  | 'tubStove'
  | 'ground'

export type PeeParcel = {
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
  id: number
}

export type PeeSplash = {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  age: number
  life: number
  size: number
}

export type PeeWisp = {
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
  yellow: boolean
}

export type SnowHit = {
  x: number
  z: number
  power: number
}

export type PeeStepResult = {
  active: boolean
  unzipped: boolean
  boost: boolean
  pressure: number
  surface: PeeSurface
  stoneHeat: number
  snowHits: SnowHit[]
  hitStonesNow: boolean
  hitBucketNow: boolean
  hitTubStoveNow: boolean
  relieved: boolean
  emptied: boolean
  autoZipped: boolean
}

export class PeeSystem {
  unzipped = false
  held = false
  boost = false
  pressure = 0
  parcels: PeeParcel[] = []
  splashes: PeeSplash[] = []
  wisps: PeeWisp[] = []
  lastSurface: PeeSurface = ''
  surfaceTimer = 0
  sessionDrained = 0
  private emitAcc = 0
  private nextId = 1
  private seed = 17
  private wispAcc = 0
  private streamTime = 0
  private autoZipTimer = 0

  private rand() {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0
    return this.seed / 4294967296
  }

  reset() {
    this.unzipped = false
    this.held = false
    this.boost = false
    this.pressure = 0
    this.parcels = []
    this.splashes = []
    this.wisps = []
    this.lastSurface = ''
    this.surfaceTimer = 0
    this.sessionDrained = 0
    this.emitAcc = 0
    this.wispAcc = 0
    this.autoZipTimer = 0
  }

  setUnzipped(
    on: boolean,
    s: Sauna,
  ): 'unzipped' | 'zipped' | 'empty' | 'blocked' {
    if (!on) {
      this.unzipped = false
      this.held = false
      this.boost = false
      this.autoZipTimer = 0
      return 'zipped'
    }
    if (s.paused || s.incapacitated || s.diving) return 'blocked'
    if (s.bladder <= 0.012) return 'empty'
    this.unzipped = true
    this.autoZipTimer = 0
    this.sessionDrained = 0
    return 'unzipped'
  }

  setBoost(on: boolean) {
    this.boost = this.unzipped && on
  }

  setHeld(on: boolean, s: Sauna): 'started' | 'empty' | 'blocked' | 'stopped' {
    if (!on) {
      this.held = false
      return 'stopped'
    }
    if (s.paused || s.incapacitated || s.diving) return 'blocked'
    if (s.bladder <= 0.012) return 'empty'
    if (!this.held) {
      this.held = true
      if (!this.unzipped) {
        this.unzipped = true
        this.sessionDrained = 0
      }
    }
    this.autoZipTimer = 0
    return 'started'
  }

  step(
    dt: number,
    c: Config,
    s: Sauna,
    eye: { x: number; y: number; z: number },
    forward: { x: number; y: number; z: number },
    playerVel: { x: number; z: number },
    snowCover: number,
  ): PeeStepResult {
    const snowHits: SnowHit[] = []
    let hitStonesNow = false
    let hitBucketNow = false
    let hitTubStoveNow = false
    let relieved = false
    let emptied = false
    let autoZipped = false
    let stoneHeat = 0
    let frameSurface: PeeSurface = ''

    if (s.paused || dt <= 0 || !c.peeEnabled) {
      if (
        !c.peeEnabled &&
        (this.unzipped || this.held || this.pressure > 0 || this.parcels.length)
      ) {
        this.reset()
        s.peeing = false
        s.peePressure = 0
      }
      return {
        active: s.peeing,
        unzipped: this.unzipped,
        boost: this.boost,
        pressure: this.pressure,
        surface: this.lastSurface,
        stoneHeat: 0,
        snowHits,
        hitStonesNow,
        hitBucketNow,
        hitTubStoveNow,
        relieved,
        emptied,
        autoZipped,
      }
    }

    this.streamTime += dt
    if (this.unzipped && (s.diving || s.incapacitated)) {
      this.unzipped = false
      this.held = false
      this.boost = false
    }
    const firing = this.unzipped && (this.held || this.boost)
    const canPee =
      firing && !s.incapacitated && !s.diving && s.bladder > 0.003

    if (!canPee && firing && s.bladder <= 0.003) {
      this.held = false
      this.boost = false
      emptied = true
      this.autoZipTimer = 0.65
    }
    if (this.unzipped && !canPee && s.bladder <= 0.003) {
      if (this.autoZipTimer <= 0) this.autoZipTimer = 0.65
      this.autoZipTimer -= dt
      if (this.autoZipTimer <= 0) {
        this.unzipped = false
        this.boost = false
        this.held = false
        autoZipped = true
      }
    }

    const wasPeeing = s.peeing
    const boosting = canPee && this.boost
    // Pressure curve: strong parabolic arc when full, RMB power-push boosts pressure & range!
    const bladderCurve = Math.pow(clamp(s.bladder), 0.52)
    const sputter =
      s.bladder < 0.12
        ? 0.55 + 0.45 * Math.sin(this.streamTime * 29)
        : 1
    const targetPressure = canPee
      ? clamp(
          (0.36 + 0.64 * bladderCurve) * sputter * (boosting ? 1.38 : 1),
          0.2,
          1.45,
        )
      : 0
    const rate = targetPressure > this.pressure ? 13 : 9.5
    this.pressure +=
      (targetPressure - this.pressure) * (1 - Math.exp(-dt * rate))
    if (this.pressure < 0.015 && !canPee) this.pressure = 0

    s.peeing = canPee || this.pressure > 0.06
    s.peePressure = clamp(this.pressure, 0, 1.45)

    if (wasPeeing && !s.peeing && this.sessionDrained > 0.22) {
      relieved = true
      s.peeRelief = clamp(0.45 + this.sessionDrained * 0.75)
      this.sessionDrained = 0
    }

    // Drain bladder & emit new ballistic fluid parcels.
    if (canPee && this.pressure > 0.04) {
      const drainRate = (0.088 + 0.052 * Math.min(1.3, this.pressure)) * (boosting ? 1.32 : 1)
      const drained = s.drainBladder(dt * drainRate)
      this.sessionDrained += drained
      if (s.bladder <= 0.003) {
        this.held = false
        this.boost = false
        emptied = true
        this.autoZipTimer = 0.65
      }

      const hLen = Math.hypot(forward.x, forward.z) || 1
      const hx = forward.x / hLen
      const hz = forward.z / hLen
      const rx = -hz
      const rz = hx

      const rawPitch = Math.asin(clamp(forward.y, -0.98, 0.98))
      // Natural slightly-upward launch offset; RMB power-push lifts arc slightly higher too!
      const launchPitch = clamp(
        rawPitch + 0.14 + (boosting ? 0.09 : 0),
        -1.15,
        0.64,
      )
      const cp = Math.cos(launchPitch)
      const sp = Math.sin(launchPitch)

      // Subtle organic fluid wobble + extra playful sway when tipsy/drunk.
      const drunk = clamp((s.alcohol - 0.25) / 0.75)
      const wobbleLat =
        (0.018 + drunk * 0.065) * Math.sin(this.streamTime * 6.8) +
        (0.011 + drunk * 0.03) * Math.cos(this.streamTime * 15.3)
      const wobbleVert =
        (0.012 + drunk * 0.035) * Math.sin(this.streamTime * 11.4)

      const dx = hx * cp + rx * wobbleLat
      const dy = sp + wobbleVert
      const dz = hz * cp + rz * wobbleLat
      const dLen = Math.hypot(dx, dy, dz) || 1

      const speed = 1.85 + 3.75 * this.pressure
      const dropY = s.kneeling ? 0.31 : s.bathing ? 0.38 : 0.54
      const ox = eye.x + hx * 0.18
      const oy = eye.y - dropY
      const oz = eye.z + hz * 0.18

      // High emission cadence (~115 parcels/sec at full pressure) for a thick, powerful stream.
      this.emitAcc += dt * (72 + 48 * this.pressure)
      const count = Math.min(10, Math.floor(this.emitAcc))
      this.emitAcc -= count
      for (let i = 0; i < count; i++) {
        const sub = count > 1 ? (i / count) * dt : 0
        const jitter = (this.rand() - 0.5) * 0.055
        const vx = (dx / dLen) * speed + playerVel.x * 0.65 + rx * jitter
        const vy = (dy / dLen) * speed + (this.rand() - 0.5) * 0.045
        const vz = (dz / dLen) * speed + playerVel.z * 0.65 + rz * jitter
        this.parcels.push({
          x: ox + vx * sub,
          y: oy + vy * sub,
          z: oz + vz * sub,
          vx,
          vy,
          vz,
          age: sub,
          life: 1.85,
          radius: 0.0085 + 0.0075 * this.pressure,
          seed: this.rand() * 20,
          id: this.nextId++,
        })
      }
      if (this.parcels.length > 260) {
        this.parcels.splice(0, this.parcels.length - 260)
      }
    }

    // Integrate ballistic parcels & detect collisions against stove stones, bucket, snow, water, wood.
    const { w, rear, sx, sz, bx, bz } = dimensions(c)
    const land = yard(c.level)
    const { outdoor } = sky(c)
    const windX = s.outdoors ? 0.24 : 0
    const windZ = s.outdoors ? 0.08 : 0
    const nextParcels: PeeParcel[] = []
    let stonesImpactWeight = 0
    let bucketImpactWeight = 0
    let indoorImpactWeight = 0

    for (const p of this.parcels) {
      p.age += dt
      if (p.age >= p.life) continue
      const prevY = p.y
      p.vy -= 9.81 * dt
      // Mild air drag & outdoor cross-breeze.
      const drag = Math.exp(-dt * 0.32)
      p.vx = p.vx * drag + windX * dt
      p.vz = p.vz * drag + windZ * dt
      const nx = p.x + p.vx * dt
      const ny = p.y + p.vy * dt
      const nz = p.z + p.vz * dt

      const inCabin =
        Math.abs(nx) <= w + 0.04 && nz >= rear - 0.04 && nz <= 2.04

      let hit: PeeSurface = ''
      let hitY = ny

      if (inCabin) {
        // 1. Sauna oven stones & hot stove body
        const distStove = Math.hypot(nx - sx, nz - sz)
        if (distStove < 0.49 && ny <= 1.13 && prevY >= 0.72) {
          hit = 'stones'
          hitY = Math.max(ny, 1.04)
        } else if (
          Math.abs(nx - sx) < 0.46 &&
          Math.abs(nz - sz) < 0.44 &&
          ny <= 1.05
        ) {
          hit = 'stones'
        } else if (
          // 2. Sauna water bucket
          Math.hypot(nx - bx, nz - bz) < 0.215 &&
          ny <= 0.745 &&
          prevY >= 0.44
        ) {
          hit = 'bucket'
          hitY = 0.72
        } else if (
          // 3. Cabin walls
          Math.abs(nx) >= w - 0.045 ||
          nz <= rear + 0.045 ||
          nz >= 1.96
        ) {
          hit = 'wood'
        } else if (ny <= 0.03) {
          // 4. Sauna floor
          hit = 'wood'
          hitY = 0.03
        }
      } else {
        // Outdoors
        const onPorch =
          nz < rear && nz >= rear - 1.98 && Math.abs(nx) < w + 0.21
        if (
          Math.abs(nx - land.stove.x) < 0.36 &&
          Math.abs(nz - land.stove.z) < 0.38 &&
          ny <= 0.96
        ) {
          hit = 'tubStove'
        } else if (
          Math.hypot(nx - land.tub.x, nz - land.tub.z) < 0.96 &&
          ny <= 0.87 &&
          prevY >= 0.7
        ) {
          hit = 'water'
          hitY = 0.86
        } else if (onPorch && ny <= 0.025) {
          hit = 'wood'
          hitY = 0.025
        } else {
          const gy = ground(land, nx, nz)
          if (gy <= waterline + 0.02 && ny <= waterline + 0.02) {
            hit = 'water'
            hitY = waterline + 0.01
          } else if (ny <= gy + 0.018) {
            hit = snowCover > 0.08 ? 'snow' : 'ground'
            hitY = gy + 0.015
          }
        }
      }

      if (hit) {
        frameSurface = hit
        this.spawnImpact(
          nx,
          hitY,
          nz,
          hit,
          s.stones,
          s.tubHeat,
          outdoor,
          p.radius,
        )
        if (hit === 'stones') {
          hitStonesNow = true
          stonesImpactWeight += dt * 0.55
        } else if (hit === 'bucket') {
          hitBucketNow = true
          bucketImpactWeight += dt * 0.55
        } else if (hit === 'wood' && inCabin) {
          indoorImpactWeight += dt * 0.45
        } else if (hit === 'tubStove') {
          hitTubStoveNow = true
        } else if (hit === 'snow') {
          snowHits.push({
            x: nx,
            z: nz,
            power: clamp(0.75 + 1.15 * this.pressure, 0.55, 1.85),
          })
        }
        continue
      }

      p.x = nx
      p.y = ny
      p.z = nz
      nextParcels.push(p)
    }
    this.parcels = nextParcels

    if (stonesImpactWeight > 0) {
      stoneHeat = s.peeOnStones(Math.min(stonesImpactWeight, dt * 1.4), c)
    }
    if (bucketImpactWeight > 0) {
      s.peeInBucket(Math.min(bucketImpactWeight, dt * 1.2))
    }
    if (indoorImpactWeight > 0) {
      s.peeIndoors(Math.min(indoorImpactWeight, dt * 1.0), c)
    }

    if (frameSurface) {
      this.lastSurface = frameSurface
      this.surfaceTimer = 0.22
    } else {
      this.surfaceTimer = Math.max(0, this.surfaceTimer - dt)
      if (this.surfaceTimer <= 0) this.lastSurface = ''
    }

    // Update splash droplets.
    const nextSplashes: PeeSplash[] = []
    for (const sp of this.splashes) {
      sp.age += dt
      if (sp.age >= sp.life) continue
      sp.vy -= 9.81 * dt
      sp.x += sp.vx * dt
      sp.y += sp.vy * dt
      sp.z += sp.vz * dt
      nextSplashes.push(sp)
    }
    this.splashes = nextSplashes

    // Update warm steam / sizzle wisps.
    const nextWisps: PeeWisp[] = []
    for (const wisp of this.wisps) {
      wisp.age += dt
      if (wisp.age >= wisp.life) continue
      const drag = Math.exp(-dt * 1.6)
      wisp.vx *= drag
      wisp.vz *= drag
      wisp.x += (wisp.vx + 0.08 * Math.sin(this.streamTime * 2.5 + wisp.y * 4)) * dt
      wisp.y += wisp.vy * dt
      wisp.z += (wisp.vz + 0.08 * Math.cos(this.streamTime * 2.1 + wisp.x * 4)) * dt
      nextWisps.push(wisp)
    }
    this.wisps = nextWisps

    return {
      active: s.peeing,
      unzipped: this.unzipped,
      boost: this.boost,
      pressure: this.pressure,
      surface: this.lastSurface,
      stoneHeat,
      snowHits,
      hitStonesNow,
      hitBucketNow,
      hitTubStoveNow,
      relieved,
      emptied,
      autoZipped,
    }
  }

  private spawnImpact(
    x: number,
    y: number,
    z: number,
    hit: PeeSurface,
    stonesTemp: number,
    tubHeat: number,
    outdoor: number,
    radius: number,
  ) {
    // Lively sparkling splash droplets bouncing off the impact point.
    const splashCount =
      hit === 'stones' || hit === 'water' || hit === 'bucket' ? 3 : 2
    if (this.splashes.length < 210) {
      for (let i = 0; i < splashCount; i++) {
        if (hit === 'snow' && i > 0 && this.rand() > 0.6) continue
        const th = this.rand() * Math.PI * 2
        const spd =
          (hit === 'stones' ? 0.78 : hit === 'water' || hit === 'bucket' ? 0.65 : 0.46) *
          (0.45 + this.rand() * 0.9)
        this.splashes.push({
          x,
          y: y + 0.012,
          z,
          vx: Math.cos(th) * spd,
          vy:
            (hit === 'stones' ? 1.15 : hit === 'water' ? 0.85 : 0.68) *
            (0.45 + this.rand() * 0.85),
          vz: Math.sin(th) * spd,
          age: 0,
          life: 0.2 + this.rand() * 0.22,
          size: radius * (0.58 + this.rand() * 0.5),
        })
      }
    }

    // Steam wisps on sizzling hot stones or warm pee hitting freezing winter snow!
    this.wispAcc += 1
    if (hit === 'stones' && stonesTemp > 82 && this.wisps.length < 130) {
      const hot = clamp((stonesTemp - 80) / 85, 0.15, 1.35)
      if (this.wispAcc >= 2) {
        this.wispAcc = 0
        const th = this.rand() * Math.PI * 2
        this.wisps.push({
          x: x + (this.rand() - 0.5) * 0.08,
          y: y + 0.04,
          z: z + (this.rand() - 0.5) * 0.08,
          vx: Math.cos(th) * (0.14 + 0.25 * hot),
          vy: 0.42 + 0.55 * hot + this.rand() * 0.25,
          vz: Math.sin(th) * (0.14 + 0.25 * hot),
          age: 0,
          life: 1.6 + this.rand() * 1.4,
          size: 0.055 + 0.045 * hot,
          grow: 0.32 + 0.26 * hot,
          density: 0.34 + 0.24 * hot,
          yellow: true,
        })
      }
    } else if (hit === 'tubStove' && tubHeat > 0.15 && this.wisps.length < 130) {
      if (this.wispAcc >= 3) {
        this.wispAcc = 0
        this.wisps.push({
          x,
          y: y + 0.04,
          z,
          vx: (this.rand() - 0.5) * 0.24,
          vy: 0.45 + 0.45 * tubHeat,
          vz: (this.rand() - 0.5) * 0.24,
          age: 0,
          life: 1.3 + this.rand() * 0.9,
          size: 0.045,
          grow: 0.24,
          density: 0.28 + 0.2 * tubHeat,
          yellow: true,
        })
      }
    } else if (hit === 'snow' && outdoor < 6 && this.wisps.length < 130) {
      // Cozy delicate warm steam wisps curling off hot pee melting cold winter snow!
      if (this.wispAcc >= 5) {
        this.wispAcc = 0
        const chill = clamp((6 - outdoor) / 18, 0.25, 1)
        this.wisps.push({
          x: x + (this.rand() - 0.5) * 0.05,
          y: y + 0.02,
          z: z + (this.rand() - 0.5) * 0.05,
          vx: 0.08 + (this.rand() - 0.5) * 0.08,
          vy: 0.2 + this.rand() * 0.16,
          vz: (this.rand() - 0.5) * 0.08,
          age: 0,
          life: 1.1 + this.rand() * 0.85,
          size: 0.032,
          grow: 0.14,
          density: 0.15 * chill,
          yellow: false,
        })
      }
    }
  }
}
