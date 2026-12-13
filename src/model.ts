import {
  ingredients,
  ingredient,
  add as addMix,
  take,
  decay,
  total,
  potency,
  dominant,
  describe,
  type Mix,
} from './infusions.ts'
export const seasons = ['Winter', 'Spring', 'Summer', 'Autumn']
export const scents = ['Pure water', ...ingredients.map((i) => i.name)]
/** Drops per bottle tip. */
export const DROPS = 3
export const defaults = {
  width: 4.4,
  depth: 4,
  layout: 1,
  wood: 0,
  lamps: 0.94,
  towels: true,
  greenery: true,
  window: true,
  season: 0,
  hour: 15.05,
  speed: 1,
  weather: 0,
  annual: false,
  fahrenheit: false,
  quality: 1,
  volume: 0.7,
  music: 0.55,
  sensitivity: 1,
  motion: true,
  draft: 0.68,
  vent: 0.25,
  dose: 200,
  aroma: 0,
}
export type Config = typeof defaults
export function readConfig(data: any): Config {
  const c = { ...defaults }
  for (const [k, v] of Object.entries(c)) {
    const value = data?.[k]
    if (
      typeof value === typeof v &&
      (typeof v === 'boolean' || Number.isFinite(value))
    )
      Object.assign(c, { [k]: value })
  }
  for (const [name, min, max] of [
    ['width', 3.4, 6.4],
    ['depth', 3.6, 6],
    ['hour', 0, 23.99],
    ['lamps', 0, 1],
    ['draft', 0, 1],
    ['vent', 0, 1],
    ['volume', 0, 1],
    ['music', 0, 1],
    ['sensitivity', 0.3, 1.9],
  ] as const)
    c[name] = clamp(c[name], min, max)
  for (const [name, values] of Object.entries({
    layout: [0, 1, 2],
    wood: [0, 1, 2],
    season: [0, 1, 2, 3],
    weather: [0, 1, 2, 3],
    quality: [0, 1, 2],
    aroma: [0, 1, 2, 3, 4, 5],
    dose: [100, 200, 350],
    speed: [0, 1, 4, 12],
  })) {
    const key = name as keyof Config
    if (!values.includes(Number(c[key])))
      Object.assign(c, { [key]: defaults[key] })
  }
  return c
}
export const clamp = (n: number, min = 0, max = 1) =>
  Math.min(max, Math.max(min, n))
export const smooth = (x: number) => {
  const a = clamp(x)
  return a * a * (3 - 2 * a)
}
export type Seat = { x: number; z: number; yaw: number; id: string }
export function dimensions(c: Config) {
  const w = c.width / 2,
    rear = 2 - c.depth,
    sx = w - 1.11,
    sz = 0.76,
    bx = sx + 0.47,
    bz = -0.35
  const seats: Seat[] = []
  const bench = (
    name: string,
    x: number,
    z: number,
    dx: number,
    dz: number,
    yaw: number,
  ) => {
    const n = Math.floor(Math.hypot(dx, dz) / 0.62)
    for (let i = 0; i < n; i++)
      seats.push({
        id: name + '-' + i,
        x: x + (dx * (i + 0.5)) / n,
        z: z + (dz * (i + 0.5)) / n,
        yaw,
      })
  }
  bench('west', -w + 0.39, rear + 0.08, 0, c.depth - 0.16, Math.PI / 2)
  if (c.layout > 0) bench('north', -w + 0.8, 1.63, c.width - 2.56, 0, Math.PI)
  if (c.layout > 1) bench('south', -w + 0.8, rear + 0.37, c.width - 2.2, 0, 0)
  return { w, rear, sx, sz, bx, bz, seats, volume: c.width * c.depth * 2.65 }
}
export type FloorPoint = { x: number; z: number }

// All bounds are for the player's centre, including body clearance.
export function walkArea(c: Config) {
  const { w, rear, sx, sz, bx, bz } = dimensions(c)
  const left = -w + 1.27
  const back = rear + 0.28
  const backBench = c.layout === 2 ? rear + 0.9 : back
  const frontBench = c.layout > 0 ? 0.68 : 1.78
  const stoveSide = sx - 0.72
  const stoveFront = sz - 0.72
  const bucketSide = bx - 0.43

  function allowed(x: number, z: number) {
    return (
      x >= left &&
      x <= w - 0.18 &&
      z > back &&
      z < 1.78 &&
      !(z > frontBench && x < w - 1.58) &&
      !(z < backBench && x < w - 1.24) &&
      !(Math.abs(x - sx) < 0.72 && Math.abs(z - sz) < 0.72) &&
      !(Math.abs(x - bx) < 0.43 && Math.abs(z - bz) < 0.43) &&
      !(x > w - 0.68 && z > 1.02) &&
      !(x > w - 0.71 && z < rear + 1.02)
    )
  }

  // Both aisles connect to the entry. Stay away from obstacle edges, even
  // in the narrowest room, so the first step can go in any direction.
  function inAisle(p: FloorPoint, right: number, front: number) {
    const padX = Math.min(0.3, (right - left) / 2)
    const padZ = Math.min(0.3, (front - backBench) / 2)
    return {
      x: clamp(p.x, left + padX, right - padX),
      z: clamp(p.z, backBench + padZ, front - padZ),
    }
  }
  const spawn = inAisle({ x: 0.015, z: -2.2 }, bucketSide, stoveFront)
  function landing(p: FloorPoint) {
    const entry = inAisle(p, bucketSide, stoveFront)
    const aisle = inAisle(p, stoveSide, frontBench)
    const distance = (q: FloorPoint) => Math.hypot(q.x - p.x, q.z - p.z)
    return distance(aisle) < distance(entry) ? aisle : entry
  }
  return { allowed, spawn, landing }
}

export function sky(c: Config) {
  const sun =
    Math.cos(((c.hour - 12.5) * Math.PI) / 12) -
    Math.cos(([5.4, 14, 20, 10][c.season] * Math.PI) / 24)
  const day = smooth((sun + 0.24) / 0.48),
    gold = 1 - smooth(Math.abs(sun) / 0.28)
  const weather = c.weather || [2, 3, 1, 3][c.season]
  return {
    day,
    gold,
    weather,
    outdoor: [-13, 5, 17, 3][c.season] + 7 * day - 3,
  }
}
export type Action =
  'light' | 'wood' | 'pour' | 'refill' | 'pause' | 'resetTimer'
export class Sauna {
  time = 0
  timer = 0
  ripple = 0
  paused = false
  lit = false
  hasBurned = false
  fuel = 0
  burn = 0
  air = 21
  wall = 21
  stones = 22
  vapour = 7
  film = 0
  steam = 0
  ceilingSteam = 0
  mist = 0
  wet = 0
  scent = 0
  scentId = 0
  water = 2000
  streak = 0
  loaded = 0
  /** Additives in the bucket, in the ladle, in the last pour and in the air. */
  bucketMix: Mix = {}
  loadedMix: Mix = {}
  pourMix: Mix = {}
  aromas: Mix = {}
  /** Colour swirl in the bucket after an additive lands, 0..1 */
  swirl = 0
  pourAge = 10
  woodAge = 10
  matchAge = 10
  refillAge = 10
  amount = 0
  infusion = 0
  lastVapor = 0
  get fireState() {
    if (this.lit) return this.fuel < 0.25 ? 'Dying down' : 'Burning'
    if (this.fuel > 0) return this.woodAge < 1.04 ? 'Loading' : 'Ready to light'
    return this.hasBurned ? 'Fire out' : 'Empty'
  }
  get fireboxLoad() {
    return Math.max(0, this.fuel - (this.woodAge < 0.82 ? 1 : 0))
  }
  private burnRate(fuel: number, draft: number) {
    return (
      (0.42 + draft * 0.93) *
      clamp(fuel * 4, 0.25, 1) *
      clamp(0.79 + fuel * 0.15, 0, 1.12)
    )
  }
  burnSeconds(draft: number) {
    // Include the slower final burn as the last log becomes coals.
    let seconds = 0
    for (let f = this.fuel; f > 0.001; f -= 0.025) {
      const step = Math.min(f, 0.025)
      seconds += (83 * step) / this.burnRate(f - step / 2, draft)
    }
    return seconds
  }
  get humidity() {
    // Saturation vapour pressure (Magnus), converted to g/m³.
    return (
      clamp(
        this.vapour /
          ((216.7 *
            6.112 *
            Math.exp((17.62 * this.air) / (243.12 + this.air))) /
            (273.15 + this.air)),
      ) * 100
    )
  }
  act(a: Action, c: Config): string {
    if (a === 'pause') {
      this.paused = !this.paused
      return this.paused ? 'Session paused' : 'Session resumed'
    }
    if (a === 'resetTimer') {
      this.timer = 0
      return 'Timer reset'
    }
    if (this.paused) return 'Resume the session first'
    if (a === 'light') {
      if (this.lit) return 'The stove is already burning'
      if (this.fuel <= 0.01) return 'Add firewood first'
      if (this.woodAge < 1.04) return 'Loading firewood'
      this.lit = true
      this.hasBurned = true
      this.matchAge = 0
      return 'Kindling lit'
    }
    if (a === 'wood') {
      if (this.woodAge < 1.1) return ''
      if (this.fuel > 4.01) return 'The firebox is full'
      this.fuel += 1
      this.woodAge = 0
      return 'Birch log added'
    }
    if (a === 'refill') {
      if (this.pourAge < 2.1) return 'Wait for the ladle'
      if (this.water >= 2000) return 'Bucket full'
      this.refillAge = 0
      return 'Filling bucket'
    }
    if (this.pourAge < 2.2 || this.refillAge < 1.5) return ''
    if (!this.loaded && !this.water) return 'Refill the bucket'
    this.ripple = 1
    this.amount = this.loaded || Math.min(c.dose, this.water)
    if (this.loaded) this.pourMix = this.loadedMix
    else {
      this.pourMix = this.splash(take(this.bucketMix, this.amount / this.water), c)
      this.water -= this.amount
    }
    this.loadedMix = {}
    this.pourAge = 0
    this.infusion = dominant(this.pourMix)
    this.loaded = 0
    if (this.stones >= 130 && this.air >= 65 && this.air <= 95) this.streak++
    const blend = describe(this.pourMix)
    return this.stones < 100
      ? 'Stones still warming'
      : (this.strength(this.pourMix) > 1.8 ? 'Strong · ' : '') +
          (blend ? blend + ' · ' : '') +
          this.amount +
          ' ml'
  }
  /** The Aroma panel adds a standard splash of its scent to every ladle. */
  private splash(mix: Mix, c: Config) {
    const quick = ingredients[c.aroma - 1]
    if (quick) mix[quick.id] = (mix[quick.id] || 0) + 1.5
    return mix
  }
  /** Scent strength of a ladle, 1 = a standard splash. */
  strength(mix: Mix) {
    return clamp(potency(mix) / 1.5, 0, 2.2)
  }
  /** Fill the ladle from the bucket, carrying its share of the additives. */
  scoop(c: Config) {
    if (this.paused || !this.water) return 0
    this.ripple = 1
    this.loaded = Math.min(c.dose, this.water)
    this.loadedMix = this.splash(take(this.bucketMix, this.loaded / this.water), c)
    this.water -= this.loaded
    return this.loaded
  }
  /** Return a full ladle to the bucket. */
  unscoop() {
    if (!this.loaded) return
    this.ripple = 1
    this.water = Math.min(2000, this.water + this.loaded)
    addMix(this.bucketMix, this.loadedMix)
    this.loaded = 0
    this.loadedMix = {}
  }
  /** Add one unit (a drop) of an additive to the bucket. */
  dose(id: string, amount = 1) {
    const item = ingredient(id)
    if (!item || this.paused) return false
    if (this.water <= 0) return false
    switch (item.kind) {
      case 'oil':
        this.bucketMix[id] = (this.bucketMix[id] || 0) + amount
        break
    }
    this.swirl = 1
    this.ripple = Math.max(this.ripple, 0.35)
    return true
  }
  /** Drops per litre in the bucket. */
  get concentration() {
    return this.water > 1 ? total(this.bucketMix) / (this.water / 1000) : 0
  }
  step(dt: number, c: Config) {
    if (this.paused) return
    this.time += dt
    this.timer += dt
    c.hour += (dt * c.speed) / 60
    if (c.hour >= 24) {
      c.hour %= 24
      if (c.annual) c.season = (c.season + 1) % 4
    }
    this.ripple *= Math.exp(-dt * 2)
    this.swirl *= Math.exp(-dt * 0.35)
    this.woodAge += dt
    this.matchAge += dt
    this.refillAge += dt
    if (this.refillAge < 1.5) {
      this.water = Math.min(2000, this.water + dt * 1500)
      this.ripple = 1
    }
    const { outdoor } = sky(c),
      vol = c.width * c.depth * 2.65
    // Accelerated thermal model. Combustion, masonry, room and wood lining have separate time constants.
    const rate = this.lit ? this.burnRate(this.fuel, c.draft) : 0
    this.burn += (rate - this.burn) * (1 - Math.exp(-dt * 1.35))
    this.fuel = Math.max(0, this.fuel - (dt * rate) / 83)
    if (this.fuel < 0.001) {
      this.fuel = 0
      this.lit = false
    }
    const transfer = (this.stones - this.air) * 0.019
    this.stones +=
      dt *
      (this.burn * 11 - transfer * 1.85 - (this.stones - this.wall) * 0.006)
    this.wall +=
      dt * ((this.air - this.wall) * 0.027 - (this.wall - outdoor) * 0.003)
    const losses =
      (0.009 + 0.018 * c.vent) * (this.air - outdoor) +
      0.036 * (this.air - this.wall)
    this.air +=
      dt *
      ((this.burn * 1.85 + transfer * 0.5) * Math.pow(46 / vol, 0.52) -
        losses * (this.lit ? 1 : 0.4) -
        Math.pow(Math.max(0, this.air - 62) / 23, 2) * 1.69)
    // Integrate the ladle outflow over this time step. A shallow film boils off, excess drains.
    const flow = (t: number) => smooth((t - 0.86) / 0.73)
    const add = this.amount * (flow(this.pourAge + dt) - flow(this.pourAge))
    this.pourAge += dt
    this.film += add
    const boiled = Math.min(
      this.film,
      Math.max(0, this.stones - 98) * 2.65 * dt,
    )
    this.film = Math.max(0, (this.film - boiled) * Math.exp(-dt * 0.44))
    this.stones -= boiled * 0.147 + add * 0.012 * clamp((this.stones - 20) / 80)
    this.vapour +=
      (boiled * 3.4) / vol + (7 - this.vapour) * dt * (0.009 + c.vent * 0.036)
    if (this.humidity >= 100) this.vapour *= Math.exp(-dt * 0.3)
    this.lastVapor = boiled / dt
    this.steam =
      this.steam * Math.exp(-dt * (0.25 + c.vent * 0.42)) + boiled / 185
    // The local jet carries vapour upward. It spreads across the ceiling
    // before mixing into the slower, room-wide suspended droplet layer.
    const exhaust = .009 + .027*c.vent + .125*c.vent**3
    const source = (this.steam * .25 * dt * 46) / vol
    this.ceilingSteam += source
    const mixed = this.ceilingSteam * (1 - Math.exp(-dt * (.115 + .08*c.vent)))
    this.ceilingSteam = (this.ceilingSteam - mixed) * Math.exp(-dt * exhaust * 1.4)
    this.mist = (this.mist + mixed) * Math.exp(-dt * exhaust)
    this.wet = clamp(this.wet * Math.exp(-dt * 0.23) + add / 190)
    const carried = total(this.pourMix)
    if (boiled > 0 && carried > 0) {
      // Each additive perfumes the air in proportion to its share of the pour.
      const gain = (boiled / 170) * this.strength(this.pourMix)
      addMix(this.aromas, this.pourMix, gain / carried)
    }
    decay(this.aromas, Math.exp(-dt * (0.03 + c.vent * 0.07)))
    this.scent = clamp(total(this.aromas))
    this.scentId = dominant(this.aromas)
  }
}
