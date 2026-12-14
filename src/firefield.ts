// Pure cellular fire-spread, timber char/scorch, glowing ember heat, and
// extinguisher foam simulation (no Babylon). Maps onto the indoor cabin footprint
// so surface.frag can sample RGBA = (fire, char, foam, heat) directly.
import { clamp, dimensions, type Config, type Sauna } from './model.ts'

export const FIRE_GRID = {
  size: 64,
  x0: -3.4,
  z0: -4.2,
  spanX: 6.8,
  spanZ: 6.4,
} as const

export type FireHotspot = {
  x: number
  y: number
  z: number
  intensity: number
  radius: number
}

export type FireStepResult = {
  active: boolean
  /** Normalized cabin fire severity (0..1). */
  intensity: number
  /** Normalized cabin char damage (0..1). */
  charred: number
  /** Weighted world XZ centroid of active flames for dynamic lighting. */
  lightX: number
  lightZ: number
  /** Flicker-free base light strength (0..1). */
  lightPower: number
  /** Average residual ember glow (0..1). */
  emberPower: number
  /** True when open firebox sparks just ignited a fresh patch. */
  sparked: boolean
  /** True when an overfired stove just scorched adjacent dry cedar into flames. */
  overheated?: boolean
}

const N = FIRE_GRID.size * FIRE_GRID.size

export class FireField {
  readonly size = FIRE_GRID.size
  readonly data = new Uint8Array(N * 4)
  private fire = new Float32Array(N)
  private char = new Float32Array(N)
  private foam = new Float32Array(N)
  private heat = new Float32Array(N)
  private nextFire = new Float32Array(N)
  private dirty = false
  private acc = 0
  private sparkAcc = 0
  private seed = 9187
  private lastStats: FireStepResult = {
    active: false,
    intensity: 0,
    charred: 0,
    lightX: 0,
    lightZ: 0,
    lightPower: 0,
    emberPower: 0,
    sparked: false,
  }

  constructor(seed = 9187) {
    this.seed = seed
  }

  private rand() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0
    return this.seed / 4294967296
  }

  toGrid(x: number, z: number): [number, number] {
    return [
      ((x - FIRE_GRID.x0) / FIRE_GRID.spanX) * this.size,
      ((z - FIRE_GRID.z0) / FIRE_GRID.spanZ) * this.size,
    ]
  }

  toWorld(i: number, j: number): [number, number] {
    return [
      FIRE_GRID.x0 + ((i + 0.5) / this.size) * FIRE_GRID.spanX,
      FIRE_GRID.z0 + ((j + 0.5) / this.size) * FIRE_GRID.spanZ,
    ]
  }

  takeDirty(): boolean {
    if (!this.dirty) return false
    this.dirty = false
    return true
  }

  get stats(): FireStepResult {
    return this.lastStats
  }

  /** Sample surface state at indoor world XZ. */
  at(x: number, z: number) {
    const [gx, gz] = this.toGrid(x, z)
    const i = Math.floor(gx),
      j = Math.floor(gz)
    if (i < 0 || j < 0 || i >= this.size || j >= this.size)
      return { fire: 0, char: 0, foam: 0, heat: 0 }
    const idx = j * this.size + i
    return {
      fire: this.fire[idx],
      char: this.char[idx],
      foam: this.foam[idx],
      heat: this.heat[idx],
    }
  }

  /** Ignite a circular patch of indoor timber. Returns cells lit. */
  ignite(x: number, z: number, radius = 0.28, intensity = 0.72, c?: Config) {
    const [cx, cz] = this.toGrid(x, z)
    const pxPerX = this.size / FIRE_GRID.spanX
    const pxPerZ = this.size / FIRE_GRID.spanZ
    const rx = Math.max(1, radius * pxPerX)
    const rz = Math.max(1, radius * pxPerZ)
    const x0 = Math.max(0, Math.floor(cx - rx))
    const x1 = Math.min(this.size - 1, Math.ceil(cx + rx))
    const z0 = Math.max(0, Math.floor(cz - rz))
    const z1 = Math.min(this.size - 1, Math.ceil(cz + rz))
    const dims = c ? dimensions(c) : null
    let lit = 0
    for (let j = z0; j <= z1; j++) {
      for (let i = x0; i <= x1; i++) {
        const d = ((i - cx) / rx) ** 2 + ((j - cz) / rz) ** 2
        if (d >= 1) continue
        if (dims) {
          const [wx, wz] = this.toWorld(i, j)
          if (Math.abs(wx) > dims.w + 0.04 || wz < dims.rear - 0.04 || wz > 2.04)
            continue
          // Skip the metal stove body footprint itself (flames lick around it).
          if (Math.abs(wx - dims.sx) < 0.36 && Math.abs(wz - dims.sz) < 0.42)
            continue
        }
        const idx = j * this.size + i
        if (this.foam[idx] > 0.35) {
          this.foam[idx] = Math.max(0, this.foam[idx] - 0.25 * (1 - d))
          continue
        }
        const f = clamp(intensity * (1 - d * 0.75))
        if (f > this.fire[idx]) {
          this.fire[idx] = f
          this.heat[idx] = Math.max(this.heat[idx], f * 0.9)
          this.char[idx] = Math.max(this.char[idx], f * 0.22)
          lit++
        }
      }
    }
    if (lit > 0) {
      this.pack()
      this.recomputeStats(false)
    }
    return lit
  }

  /**
   * Spray fire-extinguisher foam or ladle water onto a world XZ spot.
   * Returns amount of fire suppressed and foam laid down.
   */
  extinguish(
    x: number,
    z: number,
    radius = 0.5,
    strength = 0.65,
    kind: 'foam' | 'water' = 'foam',
  ) {
    const [cx, cz] = this.toGrid(x, z)
    const pxPerX = this.size / FIRE_GRID.spanX
    const pxPerZ = this.size / FIRE_GRID.spanZ
    const rx = Math.max(1, radius * pxPerX)
    const rz = Math.max(1, radius * pxPerZ)
    const x0 = Math.max(0, Math.floor(cx - rx))
    const x1 = Math.min(this.size - 1, Math.ceil(cx + rx))
    const z0 = Math.max(0, Math.floor(cz - rz))
    const z1 = Math.min(this.size - 1, Math.ceil(cz + rz))
    let suppressed = 0
    let cooled = 0
    let foamApplied = 0
    for (let j = z0; j <= z1; j++) {
      for (let i = x0; i <= x1; i++) {
        const d = ((i - cx) / rx) ** 2 + ((j - cz) / rz) ** 2
        if (d >= 1) continue
        const fall = 1 - 0.68 * d
        const idx = j * this.size + i
        const prevF = this.fire[idx]
        if (prevF > 0) {
          const drop = Math.min(prevF, strength * fall * (kind === 'foam' ? 1.55 : 0.95))
          this.fire[idx] = Math.max(0, prevF - drop)
          suppressed += drop
        }
        const prevH = this.heat[idx]
        if (prevH > 0) {
          const hDrop = Math.min(prevH, strength * fall * (kind === 'foam' ? 1.35 : 1.15))
          this.heat[idx] = Math.max(0, prevH - hDrop)
          cooled += hDrop
        }
        if (kind === 'foam') {
          const addFoam = strength * fall * 0.85
          const next = Math.min(1, this.foam[idx] + addFoam)
          foamApplied += next - this.foam[idx]
          this.foam[idx] = next
        }
      }
    }
    if (suppressed > 0 || cooled > 0 || foamApplied > 0) {
      this.pack()
      this.recomputeStats(false)
    }
    return { suppressed, cooled, foamApplied }
  }

  /** Towel scrubbing wipes residual foam and lightens surface soot/char slightly. */
  scrub(x: number, z: number, radius = 0.22, strength = 0.35) {
    const [cx, cz] = this.toGrid(x, z)
    const pxPerX = this.size / FIRE_GRID.spanX
    const pxPerZ = this.size / FIRE_GRID.spanZ
    const rx = Math.max(1, radius * pxPerX)
    const rz = Math.max(1, radius * pxPerZ)
    const x0 = Math.max(0, Math.floor(cx - rx))
    const x1 = Math.min(this.size - 1, Math.ceil(cx + rx))
    const z0 = Math.max(0, Math.floor(cz - rz))
    const z1 = Math.min(this.size - 1, Math.ceil(cz + rz))
    let removed = 0
    for (let j = z0; j <= z1; j++) {
      for (let i = x0; i <= x1; i++) {
        const d = ((i - cx) / rx) ** 2 + ((j - cz) / rz) ** 2
        if (d >= 1) continue
        const idx = j * this.size + i
        if (this.fire[idx] > 0.08) continue
        const f = strength * (1 - 0.6 * d)
        if (this.foam[idx] > 0) {
          const nv = Math.max(0, this.foam[idx] - f * 1.4)
          removed += this.foam[idx] - nv
          this.foam[idx] = nv
        }
        if (this.char[idx] > 0 && this.heat[idx] < 0.1) {
          // Light soot buffs out; deep structural char still leaves faint scorch unless scrubbed thoroughly.
          const nv = Math.max(0, this.char[idx] - f * 0.42)
          removed += (this.char[idx] - nv) * 0.5
          this.char[idx] = nv
        }
      }
    }
    if (removed > 0) {
      this.pack()
      this.recomputeStats(false)
    }
    return removed
  }

  /** Advance fire spread, char buildup, ember cooling and foam dissipation. */
  step(dt: number, c: Config, s: Sauna): FireStepResult {
    if (dt <= 0 || s.paused) return this.lastStats
    if (!c.fireRisk || !c.fireSpread) {
      if (this.lastStats.active || this.lastStats.charred > 0) {
        if (!c.fireRisk) this.clear()
      }
      return this.lastStats
    }

    let sparked = false
    let overheated = false
    const unsafe = s.fireboxHazard
    const stir = s.takeFireboxStir()
    if (unsafe || stir > 0) {
      this.sparkAcc += dt * s.fireboxRiskRate(c) + stir
      if (this.sparkAcc >= 1) {
        this.sparkAcc = unsafe ? 0.55 : 0.35
        const { sx, sz } = dimensions(c)
        const angle = (this.rand() - 0.5) * 1.5
        const dist = 0.56 + this.rand() * 0.42
        const ix = sx + Math.sin(angle) * dist * 0.85
        const iz = sz - 0.52 - Math.cos(angle) * dist * 0.52
        if (this.ignite(ix, iz, 0.24 + this.rand() * 0.1, 0.45 + 0.35 * s.burn, c) > 0) {
          sparked = true
        }
      }
    } else {
      this.sparkAcc = Math.max(0, this.sparkAcc - dt * 0.45)
    }
    if (s.takeOverheatIgnite()) {
      const { sx, sz } = dimensions(c)
      const ix = sx - 0.45 - this.rand() * 0.22
      const iz = sz - 0.48 - this.rand() * 0.26
      if (this.ignite(ix, iz, 0.26, 0.62, c) > 0) {
        sparked = true
        overheated = true
      }
    }

    // Sub-step cellular spread at ~10 Hz for smooth, deterministic spreading.
    this.acc += dt
    const STEP = 0.1
    if (this.acc < STEP) {
      if (sparked) this.lastStats.sparked = true
      if (overheated) this.lastStats.overheated = true
      return this.lastStats
    }
    const dims = dimensions(c)
    const airFactor = (0.72 + clamp((s.air - 40) / 70, 0, 0.9)) * (s.doorOpen ? 1.15 : 1)
    // Heavy steam/mist slightly dampens fire spread.
    const damp = clamp(1 - s.mist * 0.12 - s.ceilingSteam * 0.04, 0.45, 1)
    const speedScale = [0.6, 1.0, 1.5][c.fireIntensity] ?? 1.0
    const spreadRate = 0.34 * speedScale * airFactor * damp
    let changed = sparked

    while (this.acc >= STEP) {
      this.acc -= STEP
      const h = STEP
      this.nextFire.set(this.fire)
      const sz = this.size

      for (let j = 1; j < sz - 1; j++) {
        const wz = FIRE_GRID.z0 + ((j + 0.5) / sz) * FIRE_GRID.spanZ
        if (wz < dims.rear - 0.04 || wz > 2.04) continue
        for (let i = 1; i < sz - 1; i++) {
          const wx = FIRE_GRID.x0 + ((i + 0.5) / sz) * FIRE_GRID.spanX
          if (Math.abs(wx) > dims.w + 0.04) continue
          const idx = j * sz + i

          const f = this.fire[idx]
          const ch = this.char[idx]
          const fm = this.foam[idx]
          const ht = this.heat[idx]

          // Foam slowly dries/dissipates over ~45 s.
          if (fm > 0) {
            this.foam[idx] = Math.max(0, fm - h / 45)
            changed = true
          }

          // Active fire vs foam suppression & fuel burn.
          if (f > 0.002) {
            changed = true
            // Foam kills fire rapidly.
            if (fm > 0.05) {
              const nf = Math.max(0, f - h * (0.9 + fm * 3.4))
              this.nextFire[idx] = nf
              this.heat[idx] = Math.max(0, ht - h * (0.6 + fm * 2.2))
              continue
            }
            // Fuel availability: fresh wood burns hotter, heavily charred timber fades into glowing coals.
            const fuelLeft = clamp(1 - ch * 0.88, 0.08, 1)
            const growth =
              ch < 0.74
                ? h * (0.38 * fuelLeft * airFactor * damp)
                : -h * (0.09 + 0.14 * (ch - 0.74))
            const nf = clamp(f + growth)
            this.nextFire[idx] = nf < 0.015 ? 0 : nf
            // Build permanent char & ember heat.
            this.char[idx] = Math.min(1, ch + h * f * 0.055)
            this.heat[idx] = Math.min(1, Math.max(ht, f * 0.96) + h * f * 0.18)
          } else {
            // Skip stove body footprint for new spread.
            if (Math.abs(wx - dims.sx) < 0.36 && Math.abs(wz - dims.sz) < 0.42) {
              if (ht > 0) {
                this.heat[idx] = Math.max(0, ht - h * 0.08)
                changed = true
              }
              continue
            }
            // Check 8-neighborhood fire pressure to ignite adjacent wood.
            const nSum =
              this.fire[idx - 1] +
              this.fire[idx + 1] +
              this.fire[idx - sz] +
              this.fire[idx + sz] +
              0.55 *
                (this.fire[idx - sz - 1] +
                  this.fire[idx - sz + 1] +
                  this.fire[idx + sz - 1] +
                  this.fire[idx + sz + 1])
            if (nSum > 0.42 && fm < 0.22 && ch < 0.88) {
              // Slight organic irregularity so the fire front looks jagged & alive, never a rigid square.
              const jitter = 0.72 + 0.56 * this.rand()
              const preheat = h * nSum * spreadRate * jitter * (1 - fm * 2.5)
              const nh = Math.min(1, ht + preheat)
              this.heat[idx] = nh
              changed = true
              if (nh > 0.34) {
                this.nextFire[idx] = clamp(0.16 + (nh - 0.34) * 0.65)
                this.char[idx] = Math.max(ch, 0.06)
              }
            } else if (ht > 0) {
              // Cool glowing embers slowly (~22 s) unless quenched by foam.
              this.heat[idx] = Math.max(0, ht - h * (0.045 + fm * 0.5))
              changed = true
            }
          }
        }
      }
      this.fire.set(this.nextFire)
    }

    if (changed) this.pack()
    const stats = this.recomputeStats(sparked)
    if (overheated) stats.overheated = true
    return stats
  }

  /**
   * Return clustered burning hotspots for volumetric flame billboards, sparks,
   * dark fire smoke, and Radar mode pins.
   */
  hotspots(c: Config, max = 16): FireHotspot[] {
    const sz = this.size
    const block = 4
    const cells = Math.floor(sz / block)
    const dims = dimensions(c)
    const out: FireHotspot[] = []
    for (let bj = 0; bj < cells; bj++) {
      for (let bi = 0; bi < cells; bi++) {
        let sum = 0,
          wx = 0,
          wz = 0,
          peak = 0
        for (let dj = 0; dj < block; dj++) {
          const j = bj * block + dj
          for (let di = 0; di < block; di++) {
            const i = bi * block + di
            const f = this.fire[j * sz + i]
            if (f < 0.08) continue
            sum += f
            if (f > peak) peak = f
            wx += i * f
            wz += j * f
          }
        }
        if (sum < 0.28) continue
        const gi = wx / sum
        const gj = wz / sum
        const x = FIRE_GRID.x0 + ((gi + 0.5) / sz) * FIRE_GRID.spanX
        const z = FIRE_GRID.z0 + ((gj + 0.5) / sz) * FIRE_GRID.spanZ
        // Estimate bench elevation so flames sit ON top of benches where benches are!
        const y = benchElevation(x, z, c, dims)
        out.push({
          x,
          y,
          z,
          intensity: clamp(peak * 0.65 + (sum / 8) * 0.35),
          radius: 0.14 + Math.min(0.28, sum * 0.03),
        })
      }
    }
    out.sort((a, b) => b.intensity - a.intensity)
    return out.slice(0, max)
  }

  clear() {
    this.fire.fill(0)
    this.char.fill(0)
    this.foam.fill(0)
    this.heat.fill(0)
    this.nextFire.fill(0)
    this.data.fill(0)
    this.acc = 0
    this.sparkAcc = 0
    this.dirty = true
    this.lastStats = {
      active: false,
      intensity: 0,
      charred: 0,
      lightX: 0,
      lightZ: 0,
      lightPower: 0,
      emberPower: 0,
      sparked: false,
    }
  }

  private pack() {
    for (let i = 0; i < N; i++) {
      const k = i * 4
      this.data[k] = Math.round(clamp(this.fire[i]) * 255)
      this.data[k + 1] = Math.round(clamp(this.char[i]) * 255)
      this.data[k + 2] = Math.round(clamp(this.foam[i]) * 255)
      this.data[k + 3] = Math.round(clamp(this.heat[i]) * 255)
    }
    this.dirty = true
  }

  private recomputeStats(sparked: boolean): FireStepResult {
    let fireSum = 0,
      charSum = 0,
      heatSum = 0,
      lx = 0,
      lz = 0
    const sz = this.size
    for (let j = 0; j < sz; j++) {
      for (let i = 0; i < sz; i++) {
        const idx = j * sz + i
        const f = this.fire[idx]
        if (f > 0.02) {
          fireSum += f
          const [wx, wz] = this.toWorld(i, j)
          lx += wx * f
          lz += wz * f
        }
        charSum += this.char[idx]
        heatSum += this.heat[idx]
      }
    }
    // ~90 burning cells (~1.0 m²) = heavy raging cabin fire (~0.85 intensity).
    const intensity = clamp(fireSum / 95)
    const charred = clamp(charSum / 420)
    const emberPower = clamp(heatSum / 140)
    this.lastStats = {
      active: fireSum > 0.15,
      intensity,
      charred,
      lightX: fireSum > 0.05 ? lx / fireSum : 0,
      lightZ: fireSum > 0.05 ? lz / fireSum : 0,
      lightPower: clamp(Math.sqrt(intensity) * 1.15),
      emberPower,
      sparked,
    }
    return this.lastStats
  }
}

function benchElevation(
  x: number,
  z: number,
  c: Config,
  dims: ReturnType<typeof dimensions>,
) {
  const { w, rear } = dims
  // Upper west bench
  if (x < -w + 0.72) return 0.79
  // Upper north bench (L / U layout)
  if (c.layout > 0 && z > 1.28 && x < w - 1.65) return 0.79
  // Upper south bench (U layout)
  if (c.layout > 1 && z < rear + 0.72 && x < dims.door - 0.65) return 0.79
  // Lower west bench
  if (x < -w + 1.28 && z > rear + 0.1 && z < 1.28) return 0.397
  // Lower north bench
  if (c.layout > 0 && z > 0.82 && z <= 1.28 && x < w - 1.72) return 0.397
  return 0.035
}
