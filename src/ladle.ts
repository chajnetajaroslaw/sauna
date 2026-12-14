// Ladle steering and water physics over the stove. Pure, no Babylon imports,
// so every piece runs under node tests. Nothing here allocates per frame.

export type Spring = { x: number; v: number }

/** Exact critically damped spring step: frame-rate independent. */
export function critStep(s: Spring, target: number, w: number, dt: number) {
  const d = s.x - target,
    e = Math.exp(-w * dt),
    k = (s.v + w * d) * dt
  s.x = target + (d + k) * e
  s.v = (s.v - w * k) * e
}

/** Underdamped spring (slosh, wobble), sub-stepped semi-implicit at <= 1/240 s. */
export function dampedStep(
  s: Spring,
  target: number,
  w: number,
  zeta: number,
  dt: number,
) {
  const n = Math.max(1, Math.ceil(dt * 240)),
    h = dt / n
  for (let i = 0; i < n; i++) {
    s.v += (-w * w * (s.x - target) - 2 * zeta * w * s.v) * h
    s.x += s.v * h
  }
}

const sm = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export const HOVER_MIN = 0.12,
  HOVER_MAX = 0.45,
  HOVER_DEFAULT = 0.24

/**
 * Pour speed multiplier from ladle hover height (0.12..0.45 m):
 * lower is a gentler precision trickle (0.75x), higher pours faster (up to 1.5x).
 */
export function heightSpeed(hover: number) {
  const h = Math.min(HOVER_MAX, Math.max(HOVER_MIN, hover))
  if (h <= HOVER_DEFAULT)
    return 0.75 + 0.25 * ((h - HOVER_MIN) / (HOVER_DEFAULT - HOVER_MIN))
  return 1 + 0.5 * ((h - HOVER_DEFAULT) / (HOVER_MAX - HOVER_DEFAULT))
}

/** Pour rate in ml/s from cup tilt (0..1), how full the ladle is, and speed multiplier. */
export function flowRate(tilt: number, loaded: number, capacity: number, speed = 1) {
  if (loaded <= 0 || capacity <= 0 || speed <= 0) return 0
  const fill = Math.min(1, loaded / capacity),
    lip = 0.18 + 0.4 * (1 - fill)
  // About 2.7 seconds of continuous steering for the standard 200 ml dose at 1x speed.
  return 98 * speed * sm(lip, 1, tilt) * (0.35 + 0.65 * Math.sqrt(fill))
}

/** Half extents of the steerable area over the stone pile (metres). */
export const PILE_HX = 0.36,
  PILE_HZ = 0.28

/**
 * Split one mouse delta (already in metres on the stove plane, world x/z)
 * between the ladle target and the camera. Moving inward always moves the
 * ladle; pushing past the soft edge hands the motion to the camera.
 * Writes the ladle share into out[0..1] and the camera share into out[2..3].
 */
export function splitLook(
  tx: number,
  tz: number,
  dx: number,
  dz: number,
  out: Float32Array | number[],
) {
  const r = Math.max(Math.abs(tx) / PILE_HX, Math.abs(tz) / PILE_HZ)
  const edge = sm(0.7, 1, r)
  const fx = Math.sign(dx) === Math.sign(tx) && dx !== 0 ? edge : 0,
    fz = Math.sign(dz) === Math.sign(tz) && dz !== 0 ? edge : 0
  out[0] = dx * (1 - fx)
  out[1] = dz * (1 - fz)
  out[2] = dx * fx
  out[3] = dz * fz
}

// ---------------------------------------------------------------- stones

export const NX = 7,
  NZ = 5,
  PITCH_X = 0.118,
  PITCH_Z = 0.142
/** ml/(°C·s) one stone can boil off. */
export const K_CELL = 0.33
/** °C of surface cooling per ml boiled. */
export const COOL_PER_ML = 2.2

/** The stone pile as a 7x5 heat grid matching room.ts (flue gap masked). */
export class StoneGrid {
  cx = 0
  cz = 0
  readonly top = new Float32Array(NX * NZ)
  readonly mask = new Uint8Array(NX * NZ)
  readonly profile = new Float32Array(NX * NZ)
  readonly deficit = new Float32Array(NX * NZ)
  readonly film = new Float32Array(NX * NZ)
  readonly boil = new Float32Array(NX * NZ)
  private scratch = new Float32Array(NX * NZ)
  /** Boil-weighted centroid of the last step (world x/z) and total ml/s. */
  steamX = 0
  steamZ = 0
  boilRate = 0
  sleeping = true
  constructor() {
    for (let j = 0; j < NZ; j++)
      for (let i = 0; i < NX; i++) {
        const k = j * NX + i,
          di = i - 3,
          dj = j - 2
        this.mask[k] = dj > 0 && Math.abs(di) <= 1 ? 0 : 1
        // Two layers, lower towards the sides (room.ts furnish()).
        this.top[k] = 1.1 - Math.abs(di) * 0.012
        // Fire below the centre: hot ring in the middle, cooler corners.
        const d = Math.hypot(di / 3, dj / 2) / Math.SQRT2
        this.profile[k] = 25 - 55 * Math.min(1, d)
      }
  }
  setCentre(x: number, z: number) {
    this.cx = x
    this.cz = z
  }
  /** Cell index under a world x/z, or -1 off the pile / in the flue gap. */
  cellAt(x: number, z: number) {
    const i = Math.round((x - this.cx) / PITCH_X) + 3,
      j = Math.round((z - this.cz) / PITCH_Z) + 2
    if (i < 0 || i >= NX || j < 0 || j >= NZ) return -1
    const k = j * NX + i
    return this.mask[k] ? k : -1
  }
  cellX(k: number) {
    return this.cx + ((k % NX) - 3) * PITCH_X
  }
  cellZ(k: number) {
    return this.cz + (Math.floor(k / NX) - 2) * PITCH_Z
  }
  cellTemp(k: number, bulk: number) {
    return bulk + this.profile[k] - this.deficit[k]
  }
  addWater(k: number, ml: number) {
    if (k < 0 || !this.mask[k]) return
    this.film[k] += ml
    this.sleeping = false
  }
  /**
   * Spread water over the hottest cells around a landing point. The quick
   * pour uses this as its auto-steered sweep: it favours stones that still
   * have heat to give, the way a skilled hand would.
   */
  spread(x: number, z: number, ml: number, cells = 8, bulk = 0) {
    let sum = 0
    const w = this.scratch
    for (let k = 0; k < NX * NZ; k++) {
      if (!this.mask[k]) {
        w[k] = 0
        continue
      }
      const d = Math.hypot(this.cellX(k) - x, this.cellZ(k) - z)
      w[k] = Math.exp(-((d / (0.09 * Math.sqrt(cells))) ** 2))
      if (bulk > 0) w[k] *= Math.max(0.05, (this.cellTemp(k, bulk) - 98) / 250)
      sum += w[k]
    }
    if (sum <= 0) return
    for (let k = 0; k < NX * NZ; k++) if (w[k] > 0) this.addWater(k, (ml * w[k]) / sum)
  }
  /** Advance one step; returns ml boiled off. */
  step(dt: number, bulk: number, lit: boolean) {
    if (dt <= 0) return 0
    let total = 0,
      sx = 0,
      sz = 0,
      awake = false
    for (let k = 0; k < NX * NZ; k++) {
      if (!this.mask[k]) continue
      const T = bulk + this.profile[k] - this.deficit[k]
      const b = Math.min(this.film[k], Math.max(0, T - 98) * K_CELL * dt)
      this.film[k] = (this.film[k] - b) * Math.exp(-0.44 * dt)
      if (this.film[k] < 0.001) this.film[k] = 0
      this.deficit[k] += b * COOL_PER_ML
      this.boil[k] = b / dt
      total += b
      sx += b * this.cellX(k)
      sz += b * this.cellZ(k)
    }
    // Neighbour diffusion, then recovery from the masonry core.
    const s = this.scratch,
      rec = Math.exp(-dt / (lit ? 4 : 9))
    for (let k = 0; k < NX * NZ; k++) {
      if (!this.mask[k]) continue
      const i = k % NX,
        j = (k / NX) | 0
      let n = 0,
        sum = 0
      if (i > 0 && this.mask[k - 1]) (sum += this.deficit[k - 1]), n++
      if (i < NX - 1 && this.mask[k + 1]) (sum += this.deficit[k + 1]), n++
      if (j > 0 && this.mask[k - NX]) (sum += this.deficit[k - NX]), n++
      if (j < NZ - 1 && this.mask[k + NX]) (sum += this.deficit[k + NX]), n++
      const mean = n ? sum / n : this.deficit[k]
      s[k] = this.deficit[k] + Math.min(1, 0.6 * dt) * (mean - this.deficit[k])
    }
    for (let k = 0; k < NX * NZ; k++) {
      if (!this.mask[k]) continue
      this.deficit[k] = Math.max(0, s[k] * rec)
      if (this.film[k] > 0 || this.deficit[k] > 0.05) awake = true
    }
    this.sleeping = !awake
    this.boilRate = total / dt
    if (total > 0) {
      this.steamX = sx / total
      this.steamZ = sz / total
    }
    if (!awake) this.reset()
    return total
  }
  get totalFilm() {
    let f = 0
    for (let k = 0; k < NX * NZ; k++) f += this.film[k]
    return f
  }
  reset() {
    this.deficit.fill(0)
    this.film.fill(0)
    this.boil.fill(0)
    this.boilRate = 0
    this.sleeping = true
  }
}

// ---------------------------------------------------------------- stream

/** What a water parcel landed on. */
export const HIT_STONE = 0,
  HIT_STEEL = 1,
  HIT_FLOOR = 2,
  HIT_BUCKET = 3

export type HitFn = (
  kind: number,
  cell: number,
  ml: number,
  x: number,
  y: number,
  z: number,
  speed: number,
) => void

export type StreamWorld = {
  /** Stove body: centre x/z, half extents and top height (steel). */
  sx: number
  sz: number
  stoveHX: number
  stoveHZ: number
  stoveTop: number
  bx: number
  bz: number
  bucketR: number
  bucketTop: number
}

/** Ring buffer of ballistic water parcels. Arrays are allocated once. */
export class StreamPool {
  readonly n: number
  readonly x: Float32Array
  readonly y: Float32Array
  readonly z: Float32Array
  readonly vx: Float32Array
  readonly vy: Float32Array
  readonly vz: Float32Array
  readonly age: Float32Array
  readonly ml: Float32Array
  /** 1 alive, 2 broken into a drop. */
  readonly flags: Uint8Array
  /** Emission time, to decide which neighbours form a ribbon. */
  readonly born: Float32Array
  head = 0
  alive = 0
  clock = 0
  constructor(n: number) {
    this.n = n
    this.x = new Float32Array(n)
    this.y = new Float32Array(n)
    this.z = new Float32Array(n)
    this.vx = new Float32Array(n)
    this.vy = new Float32Array(n)
    this.vz = new Float32Array(n)
    this.age = new Float32Array(n)
    this.ml = new Float32Array(n)
    this.flags = new Uint8Array(n)
    this.born = new Float32Array(n)
  }
  emit(
    px: number,
    py: number,
    pz: number,
    vx: number,
    vy: number,
    vz: number,
    ml: number,
    drop: boolean,
  ) {
    const i = this.head
    if (!this.flags[i]) this.alive++
    this.x[i] = px
    this.y[i] = py
    this.z[i] = pz
    this.vx[i] = vx
    this.vy[i] = vy
    this.vz[i] = vz
    this.age[i] = 0
    this.ml[i] = ml
    this.flags[i] = drop ? 3 : 1
    this.born[i] = this.clock
    this.head = (i + 1) % this.n
  }
  step(dt: number, grid: StoneGrid, w: StreamWorld, onHit: HitFn) {
    this.clock += dt
    if (!this.alive) return
    const subs = dt > 1 / 50 ? 2 : 1,
      h = dt / subs,
      drag = 1 - 0.35 * h
    for (let i = 0; i < this.n; i++) {
      if (!this.flags[i]) continue
      for (let s = 0; s < subs; s++) {
        const oy = this.y[i]
        this.vy[i] -= 9.81 * h
        this.vx[i] *= drag
        this.vy[i] *= drag
        this.vz[i] *= drag
        this.x[i] += this.vx[i] * h
        this.y[i] += this.vy[i] * h
        this.z[i] += this.vz[i] * h
        this.age[i] += h
        const x = this.x[i],
          y = this.y[i],
          z = this.z[i]
        let kind = -1,
          cell = -1
        const c = grid.cellAt(x, z)
        if (c >= 0 && y <= grid.top[c] && oy > grid.top[c] - 0.12) {
          kind = HIT_STONE
          cell = c
          this.y[i] = grid.top[c]
        } else if (
          Math.abs(x - w.sx) < w.stoveHX &&
          Math.abs(z - w.sz) < w.stoveHZ &&
          y <= w.stoveTop
        )
          kind = HIT_STEEL
        else if (
          (x - w.bx) ** 2 + (z - w.bz) ** 2 < w.bucketR * w.bucketR &&
          y <= w.bucketTop
        )
          kind = HIT_BUCKET
        else if (y <= 0.02) {
          kind = HIT_FLOOR
          this.y[i] = 0.02
        } else if (this.age[i] > 3) kind = HIT_FLOOR
        if (kind >= 0) {
          const speed = Math.hypot(this.vx[i], this.vy[i], this.vz[i])
          onHit(kind, cell, this.ml[i], this.x[i], this.y[i], this.z[i], speed)
          this.flags[i] = 0
          this.alive--
          break
        }
      }
    }
  }
  clear() {
    this.flags.fill(0)
    this.alive = 0
  }
}

/** Small ring of splash beads thrown up where the stream lands. */
export class SplashPool {
  readonly n: number
  readonly x: Float32Array
  readonly y: Float32Array
  readonly z: Float32Array
  readonly vx: Float32Array
  readonly vy: Float32Array
  readonly vz: Float32Array
  readonly life: Float32Array
  readonly hot: Uint8Array
  head = 0
  alive = 0
  constructor(n: number) {
    this.n = n
    this.x = new Float32Array(n)
    this.y = new Float32Array(n)
    this.z = new Float32Array(n)
    this.vx = new Float32Array(n)
    this.vy = new Float32Array(n)
    this.vz = new Float32Array(n)
    this.life = new Float32Array(n)
    this.hot = new Uint8Array(n)
  }
  burst(x: number, y: number, z: number, impact: number, count: number, hot: boolean, rnd: () => number) {
    const speed = Math.sqrt(Math.max(0.2, impact) / 3)
    for (let k = 0; k < count; k++) {
      const i = this.head
      if (this.life[i] <= 0) this.alive++
      const a = rnd() * Math.PI * 2,
        up = 0.4 + rnd() * 0.6,
        v = (0.6 + rnd() * 0.6) * speed
      this.x[i] = x
      this.y[i] = y + 0.005
      this.z[i] = z
      this.vx[i] = Math.cos(a) * v * (1 - up * 0.5)
      this.vz[i] = Math.sin(a) * v * (1 - up * 0.5)
      this.vy[i] = up * v
      this.life[i] = hot ? 0.12 + rnd() * 0.1 : 0.3 + rnd() * 0.25
      this.hot[i] = hot ? 1 : 0
      this.head = (i + 1) % this.n
    }
  }
  step(dt: number) {
    if (!this.alive) return
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue
      this.life[i] -= dt
      if (this.life[i] <= 0) {
        this.alive--
        continue
      }
      this.vy[i] -= 9.81 * dt
      this.x[i] += this.vx[i] * dt
      this.y[i] += this.vy[i] * dt
      this.z[i] += this.vz[i] * dt
    }
  }
}
