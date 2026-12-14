import { type Meal } from './cooking.ts'
import { ballSize, SnowPot } from './snowpot.ts'
import {
  ingredients,
  ingredient,
  add as addMix,
  take,
  decay,
  decayMix,
  pourYield,
  exposureOf,
  total,
  potency,
  dominant,
  describe,
  type Mix,
} from './infusions.ts'
import { impairOf, bleedFromSeverity, fuelValue, stockLog, type Firewood } from './chopping.ts'
import { scenarios, type Activity } from './scenarios.ts'
import { levels, yard, yardClear } from './levels.ts'
import { StoneGrid, HIT_STONE, HIT_STEEL, HIT_BUCKET } from './ladle.ts'
import {
  newBody,
  stepBody,
  heatLimit,
  enterWater,
  hydration,
  WATER_H,
  type BodyState,
  type Exposure,
  type Traits,
} from './body.ts'
import {
  presets,
  matchPreset,
  legacyRealistic,
  rules,
} from './difficulty.ts'
import { newTracker, updateTracker, type RoundResult } from './progress.ts'
import { impairmentOf } from './impairment.ts'
export const seasons = ['Winter', 'Spring', 'Summer', 'Autumn']
export const scents = ['Pure water', ...ingredients.map((i) => i.name)]
export const scoopSizes = [100, 200, 350]
/** Drops per bottle tip. */
export const DROPS = 3
/** Maximum simultaneous towels placed on sauna benches before the oldest repositions. */
export const MAX_BENCH_TOWELS = 6
/** Maximum simultaneous placed beer bottles before the oldest disappears. */
export const MAX_BEERS = 4
export type PlacedBeer = {
  x: number
  y: number
  z: number
  yaw: number
  opened: boolean
  level: number
  outdoors: boolean
}
export type BodyActivity = 'seated' | 'stand' | 'walk' | 'sprint' | 'chop' | 'swim'
/** Moments the app turns into sounds, toasts and XP. */
export type BodyEvent =
  | { kind: 'round'; round: RoundResult; index: number }
  | { kind: 'wave'; value: number }
  | { kind: 'shock'; value: number }
  | { kind: 'iceDip'; temp: number }
  | { kind: 'slip' }
  | { kind: 'scorch'; temp: number }
export const defaults = {
  width: 4.4,
  depth: 4,
  layout: 1,
  wood: 0,
  level: 0,
  scenario: 0,
  lamps: 0.94,
  lampColor: 0xff943e,
  realistic: false,
  fatalRisk: false,
  fireRisk: false,
  airRisk: false,
  blackoutRisk: false,
  towels: true,
  greenery: true,
  window: true,
  saunaGrate: false,
  saunaCigarettes: false,
  saunaBeer: false,
  peeEnabled: true,
  speaker: true,
  speakerColor: 0,
  compactPlayer: false,
  distanceVolume: false,
  requireMatches: false,
  beerBrand: 0,
  cigaretteBrand: 0,
  matchboxBrand: 0,
  season: 0,
  hour: 15.05,
  speed: 1,
  weather: 0,
  annual: false,
  fahrenheit: false,
  quality: 1,
  autoQuality: true,
  renderScale: 1,
  steamQuality: 1,
  outsideQuality: 1,
  showFPS: false,
  volume: 0.7,
  music: 0.55,
  sensitivity: 1,
  motion: true,
  draft: 0.68,
  vent: 0.25,
  dose: 200,
  aroma: 0,
  /** Steer the ladle over the stones with the mouse; false = scripted pour. */
  ladleSteer: true,
  ladleSens: 1,
  /** Manual pour speed multiplier (0.5..2.5). */
  ladlePourSpeed: 1,
  // Body heat (A1). bodyModel false = legacy one-number warmth.
  bodyModel: true,
  bodyRate: 1,
  loylyBite: 1,
  sweatFatigue: true,
  overheatFx: true,
  heatRisk: false,
  // Cooling (A2).
  afterdrop: 1,
  glow: 1,
  coldShock: 1,
  windChill: true,
  wetChill: true,
  exposureRisk: false,
  coldRate: 1,
  // Adaptation (A3).
  progression: true,
  progressRate: 1,
  adaptationFx: true,
  detraining: false,
  // Drink (A4).
  drunkSeverity: 1,
  drunkVision: 1,
  drunkControl: 1,
  drunkBody: 1,
  drunkStumble: true,
  absorptionDelay: true,
  plungeSobers: true,
  drownRisk: false,
  // Difficulty (A5). Presets only write keys; 4 = Custom.
  difficulty: 0,
  peaceful: false,
  woodSupply: 0,
  waterSupply: 0,
  hunger: false,
  // Owned by the chopping and sickness features; presets write them.
  /** Self-injury while chopping: 0 Off, 1 Cuts, 2 Hazardous. */
  chopInjury: 0,
  /** Log chopping: 0 Casual, 1 Skilled, 2 Master. */
  chopDifficulty: 1,
  sicknessMode: 2,
  /** Toggleable manual puking with key K in Explore. */
  manualVomit: true,
  /** Toggleable farting with key J. Clouds cabin air with green foul gas. */
  fartEnabled: true,
  /** Ignore cigarette smoke irritation/nausea inside the sauna. */
  immuneSmoke: false,
  /** Ignore all bad air, foul scents, smoke, and stale-air distress. */
  immuneAir: false,
  /** Show the floating DEV panel (Air Analyzer & dev tools). */
  devPanel: false,
  // Comfort sliders, never touched by presets.
  fxShake: 1,
  fxBlur: 1,
  fxSway: 1,
  fxDoubleVision: 1,
  fxTint: 1,
  // Body HUD: 0 Minimal, 1 Standard, 2 Detailed.
  hudBody: 1,
  hints: true,
  // Window
  rmbWipe: true,
  /** 0 slow, 1 normal, 2 fast: how quickly wiped glass fogs over again. */
  fogRegrowth: 1,
  // Air
  /** Aroma particles: 0 off, 1 light, 2 full (defaults to the steam detail setting). */
  aromaFx: 1,
  woodMemory: false,
  /** Physically plausible fog colour. Off keeps the old saturated tint. */
  aromaRealism: true,
  /** Oils scorch into tar on overheated stones. */
  aromaHeatResponse: true,
  // Comedy
  /** 0 off, 1 coughs and queasiness only, 2 coughs and cartoon vomit. */
  /** 0 tough, 1 normal, 2 delicate, 3 very delicate. */
  sicknessSens: 1,
  /** Stains need scrubbing or rinsing. Off lets them fade on their own. */
  vomitCleanup: true,
  /** Vomiting empties the stomach and stops until it refills over time or with food/drink. */
  vomitStomachLimit: true,
  /** Toggleable Sense / Radar overlay (T) highlighting dirt, fire hazards and interactive items. */
  radarEnabled: true,
  /** Cabin fires spread across floor, benches and walls, leaving charred wood until extinguished. */
  fireSpread: true,
  /** Fire hazard tuning: 0 Forgiving, 1 Normal (forgiving + unwanted fires), 2 Wild. */
  fireIntensity: 1,
  /** Procedure helper guidance level: 0 Off, 1 Subtle step pill, 2 Full checklist + waypoints. */
  guideLevel: 1,
  /** Interactive breathwork (B) for relaxation, cold shock & nausea relief. */
  breathingGame: true,
  /** Hit-stop and camera kick on axe strikes (also needs `motion`). */
  chopFx: true,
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
    ['lamps', 0, 2],
    ['renderScale', 0.5, 1],
    ['lampColor', 0, 0xffffff],
    ['draft', 0, 1],
    ['vent', 0, 1],
    ['volume', 0, 1],
    ['music', 0, 1],
    ['sensitivity', 0.3, 1.9],
    ['ladleSens', 0.5, 2],
    ['ladlePourSpeed', 0.5, 2.5],
    ['loylyBite', 0, 1.5],
    ['afterdrop', 0, 1.5],
    ['glow', 0, 1.5],
    ['coldShock', 0, 1.5],
    ['coldRate', 0.5, 1.5],
    ['drunkSeverity', 0, 1.5],
    ['drunkVision', 0, 1.5],
    ['drunkControl', 0, 1.5],
    ['drunkBody', 0, 1.5],
    ['fxShake', 0, 1],
    ['fxBlur', 0, 1],
    ['fxSway', 0, 1],
    ['fxDoubleVision', 0, 1],
    ['fxTint', 0, 1],
  ] as const)
    c[name] = clamp(c[name], min, max)
  for (const [name, values] of Object.entries({
    scenario: scenarios.map((_, i) => i),
    level: levels.map((_, i) => i),
    layout: [0, 1, 2],
    wood: [0, 1, 2],
    season: [0, 1, 2, 3],
    weather: [0, 1, 2, 3],
    quality: [0, 1, 2],
    steamQuality: [0, 1, 2],
    outsideQuality: [0, 1, 2],
    aroma: [0, ...ingredients.map((_, i) => i + 1)],
    fogRegrowth: [0, 1, 2],
    aromaFx: [0, 1, 2],
    sicknessMode: [0, 1, 2],
    fireIntensity: [0, 1, 2],
    guideLevel: [0, 1, 2],
    sicknessSens: [0, 1, 2, 3],
    speakerColor: [0, 1, 2, 3],
    beerBrand: [0, 1],
    cigaretteBrand: [0, 1],
    matchboxBrand: [0, 1],
    dose: scoopSizes,
    speed: [0, 1, 4, 12],
    bodyRate: [0.8, 1, 1.25],
    progressRate: [0.5, 1, 2],
    difficulty: [0, 1, 2, 3, 4],
    woodSupply: [0, 1, 2, 3],
    waterSupply: [0, 1],
    chopInjury: [0, 1, 2],
    chopDifficulty: [0, 1, 2],
    hudBody: [0, 1, 2],
  })) {
    const key = name as keyof Config
    if (!values.includes(Number(c[key])))
      Object.assign(c, { [key]: defaults[key] })
  }
  // Migrate old single-quality preferences without losing user overrides.
  if (data?.autoQuality === undefined && ['quality', 'renderScale', 'steamQuality', 'outsideQuality']
    .some(key => data?.[key] !== undefined)) c.autoQuality = false
  if (data?.renderScale === undefined) c.renderScale = [0.65, 1, 1][c.quality]
  if (data?.steamQuality === undefined) c.steamQuality = c.quality
  if (data?.outsideQuality === undefined) c.outsideQuality = c.quality
  // Saves from before difficulty presets: Fun becomes Relaxed, Realistic
  // becomes Realistic, and every hazard switch the player stored survives.
  if (data?.difficulty === undefined) {
    const legacyReal = data?.realistic === true
    const stored = { ...c } // already validated values from the save
    Object.assign(c, presets[legacyReal ? 2 : 0])
    // Keep every switch the player stored (hazards and per-feature keys).
    for (const k of Object.keys(c) as (keyof Config)[])
      if (k !== 'difficulty' && data?.[k] !== undefined)
        Object.assign(c, { [k]: stored[k] })
    if (!legacyReal) c.fatalRisk = false // fatal was only reachable in realistic
    c.difficulty = matchPreset(c)
  }
  c.realistic = legacyRealistic(c) // derived, kept only for old readers
  if (data?.aromaFx === undefined) c.aromaFx = c.autoQuality ? 2 : c.steamQuality
  return c
}
export const clamp = (n: number, min = 0, max = 1) =>
  Math.min(max, Math.max(min, n))
export const smooth = (x: number) => {
  const a = clamp(x)
  return a * a * (3 - 2 * a)
}
export type Seat = {
  height: number
  x: number
  z: number
  yaw: number
  id: string
}
export const roomVolume = (c: Config) => c.width * c.depth * 2.65
export function stoveLayout(c: Config) {
  const w = c.width / 2,
    rear = 2 - c.depth,
    sx = w - 1.11,
    sz = 0.76,
    bx = sx + 0.47,
    bz = -0.35
  return { w, rear, sx, sz, bx, bz }
}
export function dimensions(c: Config) {
  const { w, rear, sx, sz, bx, bz } = stoveLayout(c)
  const door = Math.min(0.25, w - 1.6)
  // Left of the porch lantern, clear of the corner post even at minimum width.
  const porchTowels = { x: door - 1.28, y: 1.2, z: rear - 0.32 }
  const snowStand = { x: door + 1.02, y: 0.14, z: rear - 0.64 }
  const snowFloor = { x: bx - 0.56, y: 0.147, z: bz - 0.14 }
  const potStand = { x: sx - 0.32, y: 1.215, z: sz + 0.14 }
  const southLength = w + door - 1.43
  const seats: Seat[] = []
  const bench = (
    name: string,
    x: number,
    z: number,
    dx: number,
    dz: number,
    yaw: number,
    height = 0.79,
  ) => {
    const n = Math.floor(Math.hypot(dx, dz) / 0.62)
    for (let i = 0; i < n; i++)
      seats.push({
        height,
        id: name + '-' + i,
        x: x + (dx * (i + 0.5)) / n,
        z: z + (dz * (i + 0.5)) / n,
        yaw,
      })
  }
  bench('west', -w + 0.39, rear + 0.08, 0, c.depth - 0.16, Math.PI / 2)
  if (c.layout > 0) bench('north', -w + 0.8, 1.63, c.width - 2.56, 0, Math.PI)
  if (c.layout > 1) bench('south', -w + 0.73, rear + 0.397, southLength, 0, 0)
  const start = rear + (c.layout > 1 ? 0.78 : 0.09)
  bench(
    'low-west',
    -w + 0.94,
    start,
    0,
    (c.layout ? 0.82 : 1.91) - start,
    Math.PI / 2,
    0.397,
  )
  if (c.layout)
    bench('low-north', -w + 0.955, 1.035, c.width - 2.95, 0, Math.PI, 0.397)
  return {
    w,
    rear,
    door,
    porchTowels,
    snowStand,
    snowFloor,
    potStand,
    southLength,
    sx,
    sz,
    bx,
    bz,
    seats,
    volume: roomVolume(c),
  }
}
export type FloorPoint = { x: number; z: number }

// All bounds are for the player's centre, including body clearance.
export function walkArea(c: Config) {
  const { w, rear, sx, sz, bx, bz, door } = dimensions(c)
  const land = yard(c.level)
  const left = -w + 1.27
  const back = rear + 0.28
  const backBench = c.layout === 2 ? rear + 0.9 : back
  const frontBench = c.layout > 0 ? 0.68 : 1.78
  const stoveSide = sx - 0.72
  const stoveFront = sz - 0.72
  const bucketSide = bx - 0.43

  function allowed(x: number, z: number, open = false) {
    if (z <= rear - 0.32 || Math.abs(x) > w + 0.31 || z > 2.31)
      return (
        yardClear(land, x, z) &&
        !(
          open &&
          z > rear - 1.17 &&
          z < rear &&
          Math.abs(x - door - 0.51) < 0.16
        )
      )
    if (open && Math.abs(x - door) < 0.32 && z <= backBench + 0.01) return true
    return (
      x >= left &&
      x <= w - 0.18 &&
      z > back &&
      z < 1.78 &&
      !(z > frontBench && x < w - 1.58) &&
      !(z < backBench && x < door - 0.32) &&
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
export function lampRGB(c: Config): [number, number, number] {
  return [
    ((c.lampColor >> 16) & 255) / 255,
    ((c.lampColor >> 8) & 255) / 255,
    (c.lampColor & 255) / 255,
  ]
}

/** Clean dry splits burn steadier (x0.95), ragged splinters flare (x1.12). 0.6 = neutral. */
export function gradeBurn(grade: number) {
  const g = clamp(grade)
  return g >= 0.6 ? 1 - 0.125 * (g - 0.6) : 1 + 0.6 * (0.6 - g)
}
// A swing stores energy on the upswing. A glancing impact loses most of it.
export function splitImpact(seconds: number, offset: number) {
  const angle = Math.PI * clamp(seconds / 1.65)
  const speed = Math.sqrt(2 * 9.81 * 0.81 * (1 - Math.cos(2 * angle)))
  return 0.5 * 1.6 * speed ** 2 * clamp(1 - (offset / 0.18) ** 2)
}
export class Sauna {
  // Finite resources belong to the session. Free play keeps the rack stocked.
  // Keep the individual sticks intact when stacking, throwing and loading.
  private rackPieces: Firewood[] = []
  private armful: Firewood[] = []
  basket: Firewood[] = []
  readonly basketSize = 10
  basketLog(piece: Firewood) {
    if (this.paused || this.basket.length >= this.basketSize) return false
    this.basket.push(piece)
    return true
  }
  storeLog() {
    if (this.transfer || !this.carried || !this.basketLog(this.carriedPiece())) return false
    this.armful.pop()
    return true
  }
  takeBasketLog() {
    if (this.paused || this.transfer || this.carried >= 4 || !this.basket.length) return false
    this.armful.push(this.basket.pop()!)
    return true
  }
  #pot = new SnowPot()
  get pot() { return this.#pot }
  private potLadle = false
  scoopPot(c: Config) {
    if (this.paused || this.loaded || !['floor', 'stove'].includes(this.pot.location) || this.pot.snow) return 0
    const { amount, mix } = this.pot.draw(c.dose)
    this.potLadle = !!amount
    this.loaded = amount
    this.loadedMix = mix
    return amount
  }
  /** Pour melted water (and its proportional blend) from the snow bucket into the sauna water bucket. */
  pourPotToBucket() {
    if (this.paused || this.refillAge < 1.5 || this.pot.water < 1) return 0
    const room = Math.max(0, 2000 - this.water)
    if (room < 1) return 0
    const { amount, mix } = this.pot.draw(room)
    if (amount <= 0) return 0
    this.water = Math.min(2000, this.water + amount)
    addMix(this.bucketMix, mix)
    this.ripple = 1
    return amount
  }
  /** Ladle melted water directly from the stove snow-melting pot (Gather & melt mode). */
  scoopMelted(c: Config) {
    if (this.paused || this.loaded || !rules(c).gatherWater || this.melted < 1) return 0
    this.potLadle = false
    const amount = Math.min(c.dose, this.melted)
    this.melted -= amount
    this.loaded = amount
    this.loadedMix = this.splash({}, c)
    return amount
  }
  get rack() { return this.rackPieces.length }
  set rack(n: number) {
    const old = this.rack
    this.rackPieces.length = n
    if (n > old) this.rackPieces.fill(stockLog, old)
  }
  get carried() { return this.armful.length }
  set carried(n: number) {
    const old = this.carried
    this.armful.length = n
    if (n > old) this.armful.fill(stockLog, old)
  }
  carriedPiece(index = this.carried - 1) {
    return this.armful[index] ?? stockLog
  }
  queued = 0
  transfer: '' | 'sauna' | 'saunaQuick' | 'tub' = ''
  transferAge = 1
  transferId = 0
  snow = 0
  melted = 0
  refillLeft = 0
  cold = 0
  wetSkin = 0
  /** Remove the surface film only. Core temperature and shock recover separately. */
  towelDry(dt: number) {
    if (this.paused || this.incapacitated || this.swimming || this.bathing || this.diving) return
    this.wetSkin = Math.max(0, this.wetSkin - Math.max(0, dt) * 0.46)
    this.body.wet = this.wetSkin
  }
  injury = 0
  death = ''
  // Chopping wounds (B4.5). Blood 0..1, bleed in blood fraction per second.
  blood = 1
  bleed = 0
  /** Bandage integrity 0..1; soaks through fast in sauna heat. */
  bandage = 0
  woundSite: '' | 'shin' | 'hand' = ''
  /** Severity of the open wound, so a soaked bandage can re-open a deep cut. */
  woundSev = 0
  /** Seconds left of a faint from blood loss. */
  faint = 0
  /** Set when a neighbour has just patched you up (HUD reads and clears it). */
  patched = false
  private faintCooldown = 0
  // Firewood supply and split quality (B4.6). Grades are weighted means 0..1.
  rounds = 99
  roundClock = 0
  stamina = 1
  get rackGrade() {
    return this.rack ? this.rackPieces.reduce((sum, p) => sum + p.grade, 0) / this.rack : 0.6
  }
  get carriedGrade() {
    return this.carried ? this.armful.reduce((sum, p) => sum + p.grade, 0) / this.carried : 0.6
  }
  fuelGrade = 0.6
  fuelGreen = 0
  private woodSmoke = 0
  private loadingFuel = 1
  start(c: Config) {
    // Adaptation belongs to the player, not the session.
    const adapt = this.adapt
    Object.assign(this, new Sauna())
    // Private fields are not replaced by Object.assign.
    this.grid.reset()
    this.#pot = new SnowPot()
    const { sx, sz } = stoveLayout(c)
    this.grid.setCentre(sx, sz)
    this.adapt = adapt
    this.scenario = c.scenario
    this.water = rules(c).gatherWater ? 0 : 2000
    if (rules(c).prefilledRack) this.rack = 23
    this.rounds = rules(c).mustSplit ? 10 : 99
    this.fireboxFlare = 0
    this.fireboxStir = 0
    this.stoveOverheat = 0
    this.overheatIgnite = false
  }
  /** Open (or worsen) a wound from the axe. */
  wound(sev: number, site: 'shin' | 'hand') {
    this.bleed = Math.max(this.bleed, bleedFromSeverity(sev))
    this.woundSev = Math.max(this.woundSev, sev)
    this.woundSite = site
    // A fresh cut under an old bandage bleeds through it.
    this.bandage = Math.min(this.bandage, 0.1)
  }
  /** First-aid box: wrap the wound. */
  bandageWound() {
    if (!this.bleed && !this.woundSite) return false
    this.bandage = 1
    this.bleed *= 0.1
    return true
  }
  /** Chopping took a round from the woodpile. */
  takeRound() {
    if (this.paused || this.rounds <= 0) return false
    if (this.rounds < 99) this.rounds--
    return true
  }
  /** Attach the loose piece's properties to the latest carried slot. */
  carryGrade(piece: Firewood | number) {
    if (this.carried)
      this.armful[this.carried - 1] = typeof piece === 'number' ? { ...stockLog, grade: piece } : piece
  }
  loadFuel(piece: Firewood) {
    this.loadingFuel = fuelValue(piece)
    this.fuel += this.loadingFuel
    const fraction = this.loadingFuel / this.fuel
    this.fuelGrade += (piece.grade - this.fuelGrade) * fraction
    this.fuelGreen += (Number(piece.moisture >= 0.5) - this.fuelGreen) * fraction
    this.record('load')
  }
  private stepBlood(dt: number, c: Config) {
    if (c.peaceful) {
      this.bleed = this.faint = this.woundSev = 0
      this.woundSite = ''
      this.blood = 1
      return
    }
    const fatal = c.fatalRisk
    this.faintCooldown = Math.max(0, this.faintCooldown - dt)
    if (this.bleed > 0) {
      const hot = 1 + 0.8 * clamp(this.bodyHeat - 0.5) + (this.outdoors ? 0 : 0.4 * clamp((this.air - 60) / 40))
      const thin = 1 + 0.5 * impairOf(this)
      const chill = 1 - 0.5 * this.cold - (this.outdoors && this.bodyHeat < 0.3 ? 0.15 : 0)
      const rate = this.bleed * hot * thin * chill * (this.bandage > 0.15 ? 0.15 : 1)
      this.blood = clamp(this.blood - rate * dt)
      // Grazes clot by themselves in about 15 s; bandaged cuts slowly close.
      if (this.woundSev < 0.25) this.bleed = Math.max(0, this.bleed - dt * 0.0003)
      else if (this.bandage > 0.15) this.bleed = Math.max(0, this.bleed - dt * 0.00012)
      if (this.bleed < 0.0004) {
        this.bleed = 0
        this.woundSev = 0
        if (this.bandage <= 0.15) this.woundSite = ''
      }
    } else this.blood = clamp(this.blood + dt * 0.002)
    if (this.bandage > 0) {
      const was = this.bandage
      this.bandage = Math.max(
        0,
        this.bandage - dt * (0.004 + (!this.outdoors && this.air > 60 ? 0.012 : 0) + this.wetSkin * 0.006),
      )
      if (was > 0.15 && this.bandage <= 0.15 && this.woundSev >= 0.6)
        this.bleed = Math.max(this.bleed, 0.4 * bleedFromSeverity(this.woundSev))
      if (!this.bandage && !this.bleed) this.woundSite = ''
    }
    if (this.faint > 0) {
      this.faint = Math.max(0, this.faint - dt)
      if (!this.faint) {
        this.faintCooldown = 12
        if (!fatal) {
          // A neighbour heard the thud and patched you up.
          this.blood = Math.max(this.blood, 0.35)
          this.bleed = 0
          this.woundSev = 0
          this.bandage = 1
          this.patched = true
        } else this.bleed *= 0.5
      }
    } else if (this.blood < 0.25 && !this.faintCooldown && (this.bleed > 0 || this.blood < 0.2))
      this.faint = 5
  }
  collect(c: Config) {
    if (
      this.paused ||
      !rules(c).gatherWater ||
      this.snow + this.melted >= 1999.999
    )
      return false
    const amount = Math.min(1000, 2000 - this.snow - this.melted)
    if (c.season === 0 || sky(c).weather === 2) this.snow += amount
    else this.melted += amount
    return true
  }
  takeWood(c: Config) {
    if (this.paused || this.carried >= 4 || this.transfer) return false
    if (rules(c).finiteWood && !this.rack) return false
    this.armful.push(this.rackPieces.pop() ?? stockLog)
    return true
  }
  /** Stocked-rack mode: carry ready logs from the outdoor woodpile (up to 4). */
  carryFromPile(c: Config) {
    if (this.paused || this.transfer || !rules(c).stockedRack) return 0
    const n = Math.max(0, 4 - this.carried)
    this.carried += n
    return n
  }
  returnWood(fromBasket = false) {
    if (this.paused || this.transfer) return 0
    const source = fromBasket ? this.basket : this.armful
    const n = Math.min(Math.max(0, 23 - this.rack), source.length)
    this.rackPieces.push(...source.splice(source.length - n, n))
    return n
  }
  queueWood(dest: 'sauna' | 'tub') {
    if (
      this.paused ||
      this.queued >= this.carried ||
      (this.transfer && this.transfer !== dest)
    )
      return false
    if (
      dest === 'sauna'
        ? !this.hatchOpen ||
          this.fuel + this.queued > 4.01 ||
          (!this.transfer && this.woodAge < 1.04)
        : !this.tubOpen || this.tubFuel + this.queued > 2.01
    )
      return false
    this.queued++
    if (!this.transfer) this.nextPiece(dest)
    return true
  }
  private nextPiece(dest: 'sauna' | 'saunaQuick' | 'tub') {
    this.transfer = ''
    if (dest === 'saunaQuick') {
      this.queued = 0
      return
    }
    if (!this.queued) return
    if (!this.carried || (dest === 'sauna' ? !this.hatchOpen : !this.tubOpen)) {
      this.queued = 0
      return
    }
    this.queued--
    const piece = this.armful.pop()!
    this.transfer = dest
    this.transferAge = 0
    this.transferId++
    if (dest === 'sauna') {
      this.woodAge = 0
      this.loadFuel(piece)
      // Tossing logs one by one into an open burning firebox stirs up live embers.
      if (this.lit && this.stones >= 180 && this.burn > 0.72) {
        const hotT = clamp((this.stones - 180) / 140, 0, 1.3)
        this.addFireboxStir(0.18 + 0.18 * hotT)
      }
    } else this.tubFuel += fuelValue(piece)
  }
  /** Quickly crack the closed firebox, toss 1 log in, and shut it automatically. */
  quickLoadSauna(c: Config) {
    if (
      this.paused ||
      this.hatchOpen ||
      !this.lit ||
      !this.carried ||
      this.transfer ||
      this.fuel > 4.01 ||
      this.woodAge < 1.04
    )
      return false
    const piece = this.armful.pop()!
    this.transfer = 'saunaQuick'
    this.transferAge = 0
    this.transferId++
    this.woodAge = 0
    this.loadFuel(piece)
    // A single quick log is always safe; spamming back-to-back on a blazing stove
    // with wide-open air vents can still build enough ember flare to spill sparks.
    if (c.fireRisk && this.stones >= 180 && this.burn > 0.72) {
      const hotT = clamp((this.stones - 180) / 140, 0, 1.3)
      const draftT = 0.45 + 0.75 * c.draft + (this.doorOpen ? 0.35 : 0)
      this.addFireboxStir(clamp(0.14 + 0.24 * hotT * draftT, 0.14, 0.52))
    }
    return true
  }
  scenario = 0
  progress = 0
  get goal() {
    return scenarios[this.scenario].goals[this.progress]
  }
  record(event: Activity) {
    const goal = this.goal
    if (goal?.event === event && (!goal.when || goal.when(this)))
      this.progress++
  }
  doorOpen = false
  doorPuff = 0
  hatchOpen = false
  /** 0..1+ ember flare pressure while a hot firebox is exposed; sparks spill at >= 1. */
  fireboxFlare = 0
  private fireboxStir = 0
  /** 0..1 thermal scorch buildup when stove is severely overfired (>= 340°C) with high intake. */
  stoveOverheat = 0
  private overheatIgnite = false
  /** Shared ignition regime for the simulation, fire map and air analyzer. */
  get fireboxHazard() {
    return this.hatchOpen && this.lit && this.stones >= 180 && this.burn > 0.72
  }
  /**
   * Ember flare buildup rate (flare units / sec; 1.0 = sparks spill onto the cedar).
   * Gives a multi-second grace window at moderate sauna heat and shrinks quickly
   * when overfired with wide-open stove air intake or cabin cross-draft.
   */
  fireboxRiskRate(c: Config) {
    if (!this.fireboxHazard) return 0
    const sens = [0.65, 1.0, 1.5][c.fireIntensity] ?? 1.0
    const heatT = clamp((this.stones - 180) / 140, 0, 1.35)
    const heatF = 0.42 + heatT * 0.95 + heatT * heatT * 0.35
    const intake = 0.38 + 0.85 * c.draft
    const cross = (this.doorOpen ? 0.42 : 0) + 0.22 * c.vent
    const burnF = 0.68 + 0.45 * clamp(this.burn - 0.85, 0, 1.4)
    return 0.24 * sens * heatF * (intake + cross) * burnF
  }
  private addFireboxStir(amount: number) {
    if (amount <= 0) return
    this.fireboxFlare = Math.min(1.5, this.fireboxFlare + amount)
    this.fireboxStir = Math.min(1.5, this.fireboxStir + amount)
  }
  /** Consumed by FireField each tick so log-stirred sparks stay synced with Sauna. */
  takeFireboxStir() {
    const v = this.fireboxStir
    this.fireboxStir = 0
    return v
  }
  /** Consumed by FireField when an overfired stove scorches adjacent dry timber. */
  takeOverheatIgnite() {
    const v = this.overheatIgnite
    this.overheatIgnite = false
    return v
  }
  tubOpen = false
  tubFuel = 0
  tubLit = false
  tubHeat = 0
  tubWater = 12
  bathing = false
  outdoors = false
  swimming = false
  diving = false
  kneeling = false
  lowSeat = false
  hat = false
  /** Legacy one-number warmth (bodyModel = false). */
  legacyHeat = 0.28
  /** Two-node body (core/skin), see body.ts. */
  body: BodyState = newBody()
  /** Long-term adaptation, injected by the app from the progress save. */
  adapt = { heatA: 0, coldA: 0 }
  /** What the player is doing, for metabolism. Set by the view each frame. */
  activity: BodyActivity = 'seated'
  /** Clothing insulation, m²K/W (towel held outdoors 0.08). Set by the view. */
  insulation = 0
  /** Standing barefoot in snow (set by the view). */
  onSnow = false
  /** Eye position, for the löyly wave travel time. Set by the view. */
  head = { x: 0.6, y: 1.6, z: 1.2 }
  /** Unabsorbed alcohol, same units as `alcohol`. */
  stomach = 0
  /** 0..1 alertness from a cold shock; masks impairment. */
  clarity = 0
  /** Alcohol diuresis volume (bladder units), counted as fluid lost. */
  diuresis = 0
  /** Seconds under water while diving. */
  underwater = 0
  /** Coldest-water immersion this dip, seconds (progress stats). */
  plungeTime = 0
  /** Time left for post-swim guidance, independent of the thermal model. */
  recoveryTime = 0
  /** Round detection for adaptation (A3). */
  tracker = newTracker()
  /** Timestamp of the most recent oil-scorching pour (for optional guide tips). */
  lastScorchAt = -99
  private scorchNoticeAt = -99
  /** Finished rounds and body moments for the app to celebrate. Drain each frame. */
  events: BodyEvent[] = []
  /** Pending löyly waves on their way to the head. */
  waves: { at: number; amount: number }[] = []
  private useBody = true
  private cfg: Config | null = null
  get bodyHeat() {
    return this.useBody ? this.body.warmth : this.legacyHeat
  }
  set bodyHeat(v: number) {
    this.legacyHeat = v
  }
  /** Ready-to-cool core, °C, with the current traits. */
  get heatLimit() {
    return heatLimit(this.traits())
  }
  /** One impairment value for vision, control and physiology (A4). */
  get impairment() {
    return impairmentOf(
      this.alcohol,
      this.cfg?.drunkSeverity ?? 1,
      this.clarity,
    )
  }
  /**
   * Stable public read for other features (ladle, chopping): impairment
   * 0..1, already scaled by drunkSeverity; 0 when drunk effects are off.
   */
  get impair() {
    return clamp(this.impairment)
  }
  /** The control channel: `impair` × drunkControl, 0..1. */
  get impairControl() {
    return clamp(this.impairment * (this.cfg?.drunkControl ?? 1))
  }
  /** Perceptible shivering ramps up more slowly than metabolic heat production. */
  shiver = 0
  get hydration() {
    return hydration(this.body.sweatL, this.drinks, this.diuresis)
  }
  /** 0..1 how far past "Overheating" (limit + 0.5) the core is. */
  get heatOver() {
    if (!this.useBody || this.cfg?.overheatFx === false) return 0
    return clamp((this.body.core - (this.heatLimit + 0.5)) / 1.1)
  }
  /** Physiology traits for the body model. */
  traits(c: Config | null = this.cfg): Traits {
    const fx = c?.adaptationFx ?? true
    return {
      heatA: fx ? this.adapt.heatA : 0,
      coldA: fx ? this.adapt.coldA : 0,
      alcohol: clamp(this.impairment * (c?.drunkBody ?? 1)),
      timeScale: 5 * (c?.bodyRate ?? 1),
      heatSens: 1,
      coldSens: c?.coldRate ?? 1,
      loylyBite: c?.loylyBite ?? 1,
      afterdrop: c?.afterdrop ?? 1,
      glow: c?.glow ?? 1,
      sweatFatigue: c?.sweatFatigue ?? true,
      wetChill: c?.wetChill ?? true,
    }
  }
  /** Creek or lake temperature (moves to the environment definition later). */
  waterTemp(c: Config) {
    return [1, 4, 16, 7][c.season] ?? 7
  }
  /** What the skin is exposed to right now (A1 table). */
  exposure(c: Config, outdoor = sky(c).outdoor): Exposure {
    const met = {
      seated: 60,
      stand: 70,
      walk: 110,
      sprint: 180,
      chop: 220,
      swim: 220,
    }[this.activity]
    if (this.bathing)
      return {
        kind: 'water',
        temp: this.tubWater,
        radiant: this.tubWater,
        vapour: 0,
        hc: WATER_H.tub,
        insulation: 0,
        metabolic: 60,
      }
    if (this.swimming)
      return {
        kind: 'water',
        temp: this.waterTemp(c),
        radiant: 0,
        vapour: 0,
        hc: this.diving ? WATER_H.dive : WATER_H.swim,
        insulation: 0,
        metabolic: Math.max(met, 220),
      }
    if (this.outdoors) {
      const { weather } = sky(c)
      const wind = c.windChill
        ? [3, 2, 1, 2][c.season] + (weather > 1 ? 1 : 0)
        : 0
      return {
        kind: 'air',
        temp: outdoor,
        radiant: weather === 1 ? outdoor - 4 : outdoor,
        vapour: 4,
        hc: 3 + 6 * Math.sqrt(wind),
        insulation: this.insulation,
        metabolic: met,
        extra: this.onSnow ? -25 : 0,
      }
    }
    const off = this.kneeling ? 18 : this.lowSeat ? 12 : 0
    const level = this.kneeling ? 0.4 : this.lowSeat ? 0.6 : 1
    const wave = this.kneeling ? 0.3 : this.lowSeat ? 0.5 : 1
    const stone = clamp((this.stones - this.air) * 0.025, 0, 10) * level
    return {
      kind: 'air',
      temp: this.air - off,
      radiant: 0.6 * (this.wall - off) + 0.4 * (this.air - off) + stone - (this.hat ? 4 : 0),
      vapour: this.vapour * (1 - (1 - level) * 0.5) + this.body.burst * wave,
      hc: (4 + 7 * this.breeze + 2.5 * clamp(this.steam)) * (this.hat ? 0.92 : 1),
      insulation: 0,
      metabolic: met,
    }
  }
  /** Entering cold water: the gasp. Returns the shock level. */
  enterWater(c: Config, temp = this.waterTemp(c)) {
    if (!this.useBody || c.coldShock <= 0) return 0
    const shock = enterWater(this.body, temp, this.traits(c), c.coldShock)
    this.clarity = Math.max(this.clarity, shock)
    if (shock > 0.3) this.events.push({ kind: 'shock', value: shock })
    return shock
  }
  oxygen = 1
  distress = 0
  blackout = 0
  fire = 0
  breeze = 0
  smoke = 0
  alcohol = 0
  drinks = 0
  bladder = 0
  peeing = false
  peePressure = 0
  peeRelief = 0
  /** Cooldown between farts (seconds) and total session fart counter. */
  fartCd = 0
  fartCount = 0
  peeStonesHit = 0
  hiccupTimer = 14
  hiccupPulse = 0
  pendingHiccup = false
  appetite = { fullness: 1, poison: 0 }
  /** Available stomach contents for vomiting (0..1). Refills over time or via food/drink. */
  stomachFill = 1
  /** Pressurized fire extinguisher tank level (0..1). */
  extinguisherCharge = 1
  /** Active spreading cabin fire coverage (0..1), synced from FireField. */
  fireSpreadIntensity = 0
  /** Cumulative charred cabin timber score (0..1), synced from FireField. */
  fireChar = 0
  get alcoholStage() {
    if (this.alcohol < 0.08) return ''
    if (this.alcohol < 0.28) return 'Relaxed'
    if (this.alcohol < 0.52) return 'Warm buzz'
    if (this.alcohol < 0.76) return 'Tipsy'
    return 'Drunk'
  }
  get bladderStage() {
    if (this.bladder < 0.12) return ''
    if (this.bladder < 0.45) return 'Bladder'
    if (this.bladder < 0.72) return 'Need to go'
    if (this.bladder < 0.92) return 'Full bladder'
    return 'Bursting!'
  }
  /**
   * `absorb` (c.absorptionDelay) routes the alcohol through the stomach so it
   * hits ~40 s later; off keeps the old instant effect.
   */
  drinkBeer(amount: number, abv = 5.5, fillBladder = true, absorb = false) {
    if (this.paused || amount <= 0) return
    const frac = clamp(amount, 0, 1)
    // A cold beer is a heat sink: 0.5 L at 6 °C ≈ 65 kJ over 1.9 m² of Cc.
    if (this.useBody) this.body.core -= frac * 0.27
    else this.legacyHeat = Math.max(0, this.legacyHeat - frac * 0.14)
    this.drinks += frac
    // Gradual, fun accumulation: ~25% per 5.2% lager, ~33% per 7% Mocny Full.
    const gain = frac * (abv / 5.5) * 0.26
    if (absorb) this.stomach = clamp(this.stomach + gain, 0, 1)
    else this.alcohol = clamp(this.alcohol + gain, 0, 1)
    // Three bottles, whether sipped slowly or drunk all at once.
    if (fillBladder) this.bladder = clamp(this.bladder + frac / 3)
    // Liquid also refills stomach reserve (~35% per full bottle).
    this.stomachFill = clamp(this.stomachFill + frac * 0.35, 0, 1)
  }
  /** Jumping into the cold creek gives an immediate sobering shock. */
  coldPlunge(c: Config) {
    if (this.paused) return 0
    // Realistic: cold water clears the head for a while, not the blood.
    if (!c.plungeSobers) {
      this.clarity = Math.max(this.clarity, 0.6)
      return 0
    }
    if (this.alcohol <= 0.01) return 0
    const { outdoor } = sky(c)
    const chill = clamp((16 - outdoor) / 26)
    const drop = Math.min(this.alcohol, 0.22 + 0.16 * chill)
    this.alcohol = Math.max(0, this.alcohol - drop)
    return drop
  }
  /** Release bladder volume while peeing; returns the actual drained fraction. */
  drainBladder(amount: number) {
    if (this.paused || amount <= 0 || this.bladder <= 0) return 0
    const drained = Math.min(this.bladder, amount)
    this.bladder = Math.max(0, this.bladder - drained)
    return drained
  }
  /** Consume stomach contents while vomiting; returns the actual drained fraction. */
  drainStomach(amount: number) {
    if (this.paused || amount <= 0 || this.stomachFill <= 0) return 0
    const drained = Math.min(this.stomachFill, amount)
    this.stomachFill = Math.max(0, this.stomachFill - drained)
    return drained
  }
  /** Refill the fire extinguisher back to full pressure. */
  refillExtinguisher() {
    this.extinguisherCharge = 1
  }
  /** Pee hitting sauna oven stones boils into thick fog and pungent pee aroma. */
  peeOnStones(amount: number, c: Config) {
    if (this.paused || amount <= 0) return 0
    const hot = clamp((this.stones - 78) / 85, 0, 1.35)
    const vol = roomVolume(c)
    const scale = 46 / vol
    this.wet = clamp(this.wet + amount * 0.7)
    this.stones = Math.max(20, this.stones - amount * hot * 12)
    if (hot > 0.04) {
      const boiledMl = amount * 210 * hot
      this.vapour += (boiledMl * 3.4) / vol
      this.lastVapor = Math.max(this.lastVapor, boiledMl * 4.5)
      this.steam = Math.min(4.5, this.steam + amount * hot * 1.45)
      this.ceilingSteam = Math.min(
        5,
        this.ceilingSteam + amount * hot * 1.05 * scale,
      )
      this.mist = Math.min(5, this.mist + amount * hot * 0.72 * scale)
      this.aromas.pee = Math.min(
        1.6,
        (this.aromas.pee || 0) + amount * (0.45 + 1.25 * hot) * scale,
      )
    } else if (!this.outdoors) {
      this.aromas.pee = Math.min(
        1.2,
        (this.aromas.pee || 0) + amount * 0.22 * scale,
      )
    }
    this.scent = clamp(total(this.aromas))
    this.peeStonesHit = clamp(this.peeStonesHit + amount * (0.6 + hot * 2.4))
    return hot
  }
  /** Peeing into the sauna bucket contaminates the water so future pours steam pee too. */
  peeInBucket(amount: number) {
    if (this.paused || amount <= 0) return
    this.water = Math.min(2000, this.water + amount * 160)
    this.bucketMix.pee = (this.bucketMix.pee || 0) + amount * 2.6
    this.ripple = 1
    this.swirl = 1
  }
  /** Peeing into the snow bucket creates pee-infused snow (for yellow snowballs) or pee-infused water. */
  peeInSnowPot(amount: number) {
    if (this.paused || amount <= 0) return false
    return this.#pot.pee(amount)
  }
  /** Peeing on the indoor sauna floor or benches leaves a faint unmistakable whiff. */
  peeIndoors(amount: number, c: Config) {
    if (this.paused || this.outdoors || amount <= 0) return
    const scale = 46 / (roomVolume(c))
    this.aromas.pee = Math.min(
      0.85,
      (this.aromas.pee || 0) + amount * 0.14 * scale,
    )
    this.scent = clamp(total(this.aromas))
  }
  /** Release a fart: clouds indoor sauna air with green foul gas that can trigger coughing & puking. */
  fart(c: Config): 'ok' | 'disabled' | 'cooldown' | 'blocked' {
    if (!c.fartEnabled) return 'disabled'
    if (this.paused || this.incapacitated || this.diving) return 'blocked'
    if (this.fartCd > 0) return 'cooldown'
    this.fartCd = 0.55
    this.fartCount++
    this.appetite.fullness = Math.max(0, this.appetite.fullness - 0.015)
    if (!this.outdoors) {
      const scale = 46 / roomVolume(c)
      this.aromas.fart = Math.min(2.2, (this.aromas.fart || 0) + 0.36 * scale)
      this.scent = clamp(total(this.aromas))
      // Light haze lets the subtle green volumetric tint read even in a dry sauna.
      if (this.mist < 1.2) this.mist = Math.min(1.2, this.mist + 0.14 * scale)
      if (this.ceilingSteam < 0.9)
        this.ceilingSteam = Math.min(0.9, this.ceilingSteam + 0.06 * scale)
    }
    return 'ok'
  }
  /** Spilling beer on sauna oven stones boils into malty beer steam & intoxicating aroma. */
  spillBeerOnStones(amount: number, c: Config) {
    if (this.paused || amount <= 0) return 0
    const hot = clamp((this.stones - 78) / 85, 0, 1.35)
    const vol = roomVolume(c)
    const scale = 46 / vol
    this.wet = clamp(this.wet + amount * 0.72)
    this.stones = Math.max(20, this.stones - amount * hot * 11)
    if (hot > 0.04) {
      const boiledMl = amount * 230 * hot
      this.vapour += (boiledMl * 3.4) / vol
      this.lastVapor = Math.max(this.lastVapor, boiledMl * 4.5)
      this.steam = Math.min(4.5, this.steam + amount * hot * 1.5)
      this.ceilingSteam = Math.min(
        5,
        this.ceilingSteam + amount * hot * 1.1 * scale,
      )
      this.mist = Math.min(5, this.mist + amount * hot * 0.76 * scale)
      this.aromas.beer = Math.min(
        1.6,
        (this.aromas.beer || 0) + amount * (0.55 + 1.35 * hot) * scale,
      )
    } else if (!this.outdoors) {
      this.aromas.beer = Math.min(
        1.2,
        (this.aromas.beer || 0) + amount * 0.28 * scale,
      )
    }
    this.scent = clamp(total(this.aromas))
    return hot
  }
  /** Spilling beer into the sauna bucket mixes beer into the pour water. */
  spillBeerInBucket(amount: number) {
    if (this.paused || amount <= 0) return
    this.water = Math.min(2000, this.water + amount * 220)
    this.bucketMix.beer = (this.bucketMix.beer || 0) + amount * 2.8
    this.ripple = 1
    this.swirl = 1
  }
  /** Spilling beer indoors releases warm malty beer aroma and light haze. */
  spillBeerIndoors(amount: number, c: Config) {
    if (this.paused || this.outdoors || amount <= 0) return
    const scale = 46 / (roomVolume(c))
    this.ceilingSteam = Math.min(5, this.ceilingSteam + amount * 0.14 * scale)
    this.mist = Math.min(5, this.mist + amount * 0.12 * scale)
    this.aromas.beer = Math.min(
      1.1,
      (this.aromas.beer || 0) + amount * 0.28 * scale,
    )
    this.scent = clamp(total(this.aromas))
  }
  get pace() {
    const drunkPace =
      1 - smooth((this.impairControl - 0.35) / 0.65) * 0.16
    return (
      (this.appetite.poison ? 0.68 : 1) *
      (this.appetite.fullness < 0.18 ? 0.75 : 1) *
      (this.heatOver > 0 ? 0.85 : 1) *
      drunkPace
    )
  }
  bite(meal: Meal, c: Config) {
    if (this.paused || !meal.bites) return
    meal.bites--
    // Eating food quickly replenishes stomach volume (even when Realistic hunger is off).
    this.stomachFill = clamp(
      this.stomachFill + (meal.kind === 'steak' ? 0.3 : 0.25),
      0,
      1,
    )
    if (!rules(c).hunger) return
    const a = this.appetite
    if (meal.state !== 'Ready')
      a.poison = Math.max(a.poison, meal.state === 'Burnt' ? 20 : 36)
    else
      a.fullness = Math.min(
        1,
        a.fullness + (meal.kind === 'steak' ? 0.16 : 0.13),
      )
  }
  grill: (Meal | null)[] = [null, null]
  /** Ordered list (oldest first) of bench seat indices currently covered by towels. */
  towelSeats: number[] = []
  get towelSeat() {
    return this.towelSeats.length
      ? this.towelSeats[this.towelSeats.length - 1]
      : -1
  }
  set towelSeat(seat: number) {
    if (seat < 0) this.towelSeats = []
    else this.placeTowel(seat)
  }
  hasTowel(seat: number) {
    return this.towelSeats.includes(seat)
  }
  placeTowel(seat: number, max = MAX_BENCH_TOWELS): 'placed' | 'moved' | 'exists' {
    if (seat < 0) return 'exists'
    const idx = this.towelSeats.indexOf(seat)
    if (idx >= 0) {
      // Refresh recency without duplicating.
      this.towelSeats.splice(idx, 1)
      this.towelSeats.push(seat)
      return 'exists'
    }
    const cap = Math.max(1, Math.floor(max))
    let moved = false
    while (this.towelSeats.length >= cap) {
      this.towelSeats.shift()
      moved = true
    }
    this.towelSeats.push(seat)
    return moved ? 'moved' : 'placed'
  }
  removeTowel(seat: number) {
    const idx = this.towelSeats.indexOf(seat)
    if (idx < 0) return false
    this.towelSeats.splice(idx, 1)
    return true
  }
  clearTowels() {
    this.towelSeats = []
  }
  /** Ordered list (oldest first) of placed beer bottles in the world. */
  placedBeers: PlacedBeer[] = []
  placeBeer(beer: PlacedBeer, max = MAX_BEERS): 'placed' | 'evicted' {
    const cap = Math.max(1, Math.floor(max))
    let evicted = false
    while (this.placedBeers.length >= cap) {
      this.placedBeers.shift()
      evicted = true
    }
    this.placedBeers.push({ ...beer })
    return evicted ? 'evicted' : 'placed'
  }
  takePlacedBeer(index: number): PlacedBeer | undefined {
    if (index < 0 || index >= this.placedBeers.length) return undefined
    return this.placedBeers.splice(index, 1)[0]
  }
  clearBeers() {
    this.placedBeers = []
  }
  /** Vomit on sauna oven stones: sizzling green-yellow steam and a stink that lingers. */
  vomitOnStones(amount: number, c: Config) {
    if (this.paused || amount <= 0) return 0
    const hot = clamp((this.stones - 82) / 85, 0, 1.35)
    const vol = roomVolume(c)
    const scale = 46 / vol
    this.wet = clamp(this.wet + amount * 3)
    this.stones = Math.max(20, this.stones - amount * hot * 30)
    if (hot > 0.04) {
      const boiledMl = amount * 420 * hot
      this.vapour += (boiledMl * 3.4) / vol
      this.lastVapor = Math.max(this.lastVapor, boiledMl * 4.5)
      this.steam = Math.min(4.5, this.steam + amount * hot * 3.2)
      this.mist = Math.min(5, this.mist + amount * hot * 1.4 * scale)
    }
    this.aromas.vomit = Math.min(
      1.6,
      (this.aromas.vomit || 0) + amount * (hot > 0.04 ? 1.2 + 2 * hot : 0.5) * scale * 3,
    )
    this.scent = clamp(total(this.aromas))
    return hot
  }
  /** Being sick into the sauna bucket spoils the water for the next pours. */
  vomitInBucket(amount: number) {
    if (this.paused || amount <= 0) return
    this.bucketMix.vomit = (this.bucketMix.vomit || 0) + amount * 2.2
    this.ripple = 1
    this.swirl = 1
  }
  /** A mess on the cabin floor or benches smells until it is cleaned up. */
  vomitIndoors(amount: number, c: Config) {
    if (this.paused || this.outdoors || amount <= 0) return
    this.aromas.vomit = Math.min(
      0.85,
      (this.aromas.vomit || 0) + amount * 0.5 * (46 / (roomVolume(c))) * 2,
    )
    this.scent = clamp(total(this.aromas))
  }
  /** Total size of indoor vomit stains (set by the stain map). Keeps the room smelling. */
  indoorStain = 0
  peeStain = 0
  cookingPower(i: number) {
    return i === 0
      ? clamp((this.stones - 64) / 104, 0, 1.45)
      : clamp((this.tubHeat - 0.12) * 1.32)
  }
  get incapacitated() {
    return this.blackout > 0 || !!this.death || this.faint > 0
  }
  lightTub() {
    if (
      this.paused ||
      this.transfer ||
      !this.tubOpen ||
      !this.tubFuel ||
      this.tubLit
    )
      return false
    this.tubLit = true
    return true
  }
  fan(power: number) {
    if (this.paused) return
    this.breeze = power
    if (!this.outdoors) this.record('wave')
    if (!this.outdoors) {
      const amount = this.ceilingSteam * power * 0.32
      this.ceilingSteam -= amount
      this.mist += amount
    }
  }
  /** Cigarette smoke fills an enclosed sauna with hazy fog and tobacco aroma. */
  addSmoke(amount: number, c: Config) {
    if (this.paused || this.outdoors || amount <= 0) return
    const scale = 46 / (roomVolume(c))
    this.ceilingSteam = Math.min(5, this.ceilingSteam + amount * 0.44 * scale)
    this.mist = Math.min(5, this.mist + amount * 0.34 * scale)
    this.aromas.smoke = Math.min(
      1.4,
      (this.aromas.smoke || 0) + amount * 0.38 * scale,
    )
    this.scent = clamp(total(this.aromas))
  }
  private surroundings(dt: number, c: Config, outdoor: number) {
    if (c.peaceful) {
      this.alcohol = this.stomach = this.hiccupPulse = this.diuresis = this.shiver = 0
      for (const id of ['beer', 'pee', 'vomit', 'smoke', 'tar', 'char']) delete this.aromas[id]
    }
    if (this.doorPuff > 0) this.doorPuff = Math.max(0, this.doorPuff - dt)
    if (this.transfer) {
      this.transferAge += dt
      if (this.transfer === 'sauna') this.woodAge = 3.1 * this.transferAge
      else if (this.transfer === 'saunaQuick') this.woodAge = 1.55 * this.transferAge
      const dur = this.transfer === 'saunaQuick' ? 0.72 : 0.36
      if (this.transferAge >= dur) this.nextPiece(this.transfer)
    }
    const thaw = Math.min(this.snow, dt * clamp((this.stones - 46) / 120) * 73)
    this.snow -= thaw
    this.melted += thaw
    if (!this.snow && thaw) this.melted = Math.round(this.melted)
    if (this.tubLit && !c.peaceful) {
      this.tubFuel = Math.max(0, this.tubFuel - dt / 93)
      if (!this.tubFuel) this.tubLit = false
    }
    this.tubHeat +=
      (Number(this.tubLit) * (this.tubOpen ? 0.65 : 1) - this.tubHeat) *
      (1 - Math.exp(-dt * 0.22))
    this.tubWater +=
      dt *
      (this.tubHeat * 0.022 * (53 - this.tubWater) -
        0.0018 * (this.tubWater - outdoor))
    this.tubWater = Math.max(1, this.tubWater)
    if (this.bathing) this.record('bathe')
    if (this.swimming) this.record('swim')
    if (this.diving) this.record('dive')
    this.smoke = Math.max(0, this.smoke - dt * 0.42)
    if (this.peeStain > 0.001 && !this.outdoors)
      this.aromas.pee = Math.min(0.85, (this.aromas.pee || 0) + dt * 0.009 * Math.min(2, this.peeStain))
    if (this.indoorStain > 0.001 && !this.outdoors)
      this.aromas.vomit = Math.min(
        0.85,
        (this.aromas.vomit || 0) + dt * 0.012 * Math.min(2, this.indoorStain),
      )
    this.breeze *= Math.exp(-dt * 1.35)
    this.cfg = c
    this.useBody = c.bodyModel
    // Delayed absorption: the stomach empties into the blood over ~40 s.
    if (this.stomach > 0) {
      const x =
        c.absorptionDelay === false
          ? this.stomach
          : this.stomach * (1 - Math.exp(-dt / 40))
      this.stomach = Math.max(0, this.stomach - x)
      if (this.stomach < 1e-5) this.stomach = 0
      this.alcohol = clamp(this.alcohol + x)
    }
    this.clarity *= Math.exp(-dt / 30)
    const rained = this.outdoors && sky(c).weather === 3
    if (c.bodyModel) this.bodyStep(dt, c, outdoor, rained)
    else this.legacyBody(dt, c, outdoor, rained)
    const chill = c.bodyModel ? clamp(this.body.shiv / 250) : clamp((this.cold - 0.38) * 1.6)
    this.shiver += (chill - this.shiver) * (1 - Math.exp(-dt / (chill > this.shiver ? 6 : 1.5)))
    this.recoveryTime = this.swimming || this.bathing ? 45
      : !this.outdoors && !this.wetSkin ? 0 : Math.max(0, this.recoveryTime - dt)
    const unsafe = this.fireboxHazard
    if (!c.fireRisk) {
      this.fireboxFlare = 0
      this.fireboxStir = 0
      this.stoveOverheat = 0
      this.overheatIgnite = false
    } else if (unsafe) {
      this.fireboxFlare = Math.min(1.5, this.fireboxFlare + dt * this.fireboxRiskRate(c))
    } else {
      this.fireboxFlare = Math.max(0, this.fireboxFlare - dt * 0.45)
    }
    // Unwanted fire from severely overfiring the stove (>= 335°C with high intake) in Normal/Wild mode.
    if (c.fireRisk && c.fireIntensity >= 1 && this.lit && this.stones >= 335 && c.draft > 0.5) {
      const overT = clamp((this.stones - 335) / 40, 0.25, 1.5)
      const rate = (c.fireIntensity === 2 ? 0.088 : 0.055) * overT * (0.6 + 0.6 * c.draft)
      this.stoveOverheat = Math.min(1, this.stoveOverheat + dt * rate)
      if (this.stoveOverheat > 0.35 && !this.outdoors) {
        this.aromas.char = Math.min(1.2, (this.aromas.char || 0) + dt * 0.035 * this.stoveOverheat)
        this.scent = clamp(total(this.aromas))
      }
      if (this.stoveOverheat >= 1) {
        this.stoveOverheat = 0.45
        this.overheatIgnite = true
        this.fire = Math.max(this.fire, 0.18)
      }
    } else {
      this.stoveOverheat = Math.max(0, this.stoveOverheat - dt * 0.25)
    }
    const spilling = (unsafe || this.transfer === 'saunaQuick') && this.fireboxFlare >= 1
    const spreadActive = c.fireSpread && this.fireSpreadIntensity > 0.015
    const fireDelta = spilling
      ? 0.047 + (spreadActive ? this.fireSpreadIntensity * 0.05 : 0)
      : spreadActive
        ? (this.fireSpreadIntensity - this.fire) * 0.45 + 0.012 * this.fireSpreadIntensity
        : -0.18
    this.fire = c.fireRisk ? clamp(this.fire + dt * fireDelta) : 0
    if (spreadActive && c.fireRisk) {
      this.smoke = clamp(this.smoke + dt * this.fireSpreadIntensity * 0.55)
      if (!this.outdoors) {
        this.aromas.smoke = Math.min(1.4, (this.aromas.smoke || 0) + dt * this.fireSpreadIntensity * 0.18)
        this.aromas.char = Math.min(1.2, (this.aromas.char || 0) + dt * this.fireSpreadIntensity * 0.14)
        this.scent = clamp(total(this.aromas))
      }
    }
    const fresh = this.doorOpen ? 1 : c.vent
    const stale = clamp((this.air - 74) / 10) * clamp(1 - fresh * 5)
    this.oxygen = c.airRisk
      ? clamp(
          this.oxygen +
            dt * ((1 - this.oxygen) * (0.006 + 0.36 * fresh) - stale * 0.033),
        )
      : 1
    this.distress =
      c.airRisk && !c.immuneAir && !this.outdoors
        ? clamp((0.81 - this.oxygen) * 1.26)
        : 0
    this.grill.forEach((meal, i) => {
      if (!meal) return
      const power = this.cookingPower(i)
      meal.cook(dt, power)
      if (!i && !meal.flight && power) {
        const id = meal.state === 'Burnt' ? 'char' : meal.kind
        this.aromas[id] = Math.min(
          1,
          (this.aromas[id] || 0) + dt * power * 0.078,
        )
      }
    })
    if (rules(c).hunger) {
      const a = this.appetite
      a.fullness = Math.max(0, a.fullness - (dt / 390) * (a.poison ? 2 : 1))
      a.poison = Math.max(0, a.poison - dt)
    }
    // Stomach slowly refills passively (~75 s from empty to full) so puking recovers over time.
    if (this.stomachFill < 1) {
      this.stomachFill = Math.min(1, this.stomachFill + dt / 75)
    }
    // Alcohol metabolizes slowly; cold lake plunges sober you up much faster!
    if (this.alcohol > 0) {
      // Without plungeSobers (Realistic) water does not burn alcohol.
      const water = c.plungeSobers !== false
      const soberRate =
        this.diving && water
          ? 0.095
          : this.swimming && water
            ? 0.055
            : this.outdoors || this.swimming
              ? 0.0028
              : 0.0018
      // The liver works on blood alcohol once the stomach has mostly emptied,
      // so a delayed drink peaks later but about as high as an instant one.
      const absorbing = clamp(1 - this.stomach / 0.03)
      this.alcohol = Math.max(0, this.alcohol - soberRate * absorbing * dt)
      // Alcohol still affects hydration. Bladder volume is counted once, at intake.
      if (this.alcohol > 0.08) this.diuresis += dt * 0.0022 * this.alcohol
    }
    // Warm beer steam aroma inside the sauna slowly raises drunkness by air concentration.
    const beerAir = this.aromas.beer || 0
    if (!this.outdoors && beerAir > 0.04) {
      this.alcohol = clamp(this.alcohol + dt * beerAir * 0.015, 0, 1)
    }
    if (!c.peeEnabled) {
      this.bladder = 0
      this.peeing = false
      this.peePressure = 0
    }
    this.fartCd = Math.max(0, this.fartCd - dt)
    if (!c.fartEnabled && this.aromas.fart) {
      delete this.aromas.fart
      this.scent = clamp(total(this.aromas))
    }
    this.peeStonesHit = Math.max(0, this.peeStonesHit - dt * 1.45)
    this.peeRelief = Math.max(0, this.peeRelief - dt * 1.1)
    this.hiccupPulse = Math.max(0, this.hiccupPulse - dt * 4.5)
    if (this.alcohol > 0.38 && !this.diving && !this.incapacitated) {
      this.hiccupTimer -= dt
      if (this.hiccupTimer <= 0) {
        this.hiccupTimer =
          18 - this.alcohol * 8.5 + (Math.sin(this.time * 7.3) * 0.5 + 0.5) * 6
        this.hiccupPulse = 0.45 + 0.55 * this.alcohol
        this.pendingHiccup = true
      }
    } else {
      this.hiccupTimer = Math.max(this.hiccupTimer, 8)
    }
    if (this.rounds < 10) {
      this.roundClock += dt
      if (this.roundClock >= 240) {
        this.roundClock -= 240
        this.rounds++
      }
    }
    this.stepBlood(dt, c)
    const core = this.body.core
    const drowning =
      c.drownRisk &&
      this.diving &&
      this.underwater > 4 &&
      this.body.shock > 0.3 &&
      this.impair > 0.6
    const danger =
      this.blood <= 0.05 && c.fatalRisk
        ? 'Blood loss'
        : this.cold > 0.96
        ? 'Exposure'
        : !this.outdoors && this.fire > 0.82
          ? 'Cabin fire'
          : this.distress > 0.93
            ? 'Suffocation'
            : c.bodyModel && c.heatRisk && core >= 40.6
              ? 'Heat stroke'
              : drowning
                ? 'Drowning'
                : !this.appetite.fullness
                  ? 'Starvation'
                  : ''
    this.injury =
      c.fatalRisk
        ? clamp(
            this.injury +
              dt *
                (danger
                  ? danger === 'Suffocation'
                    ? 0.34
                    : danger === 'Starvation'
                      ? 0.016
                      : 0.145
                  : -0.22),
          )
        : 0
    if (this.injury >= 1 && danger) {
      this.death = danger
      this.paused = true
      return
    }
    const airFaint = c.airRisk && c.blackoutRisk
    // Heat exhaustion, or drunk in the heat (A1/A4), only with heatRisk.
    const heatFaint =
      c.bodyModel &&
      c.heatRisk &&
      !this.outdoors &&
      (core >= 39.6 || (this.impair > 0.7 && core > 39.3))
    if (!airFaint && !c.heatRisk) this.blackout = 0
    else if (this.blackout > 0) {
      this.blackout = Math.max(0, this.blackout - dt)
      if (!this.blackout) {
        this.oxygen = 1
        this.doorOpen = true
        this.hatchOpen = false
        this.fireboxFlare = 0
        this.fireboxStir = 0
        this.stoveOverheat = 0
        this.overheatIgnite = false
        this.distress = 0
        // You come to on the cooler floor, a little below your limit.
        if (c.bodyModel && core > this.heatLimit) {
          this.body.core = this.heatLimit - 0.2
          this.kneeling = true
        }
      }
    } else if ((airFaint && this.distress > 0.97) || heatFaint)
      this.blackout = 4
  }
  /** Two-node body model (A1/A2) and round tracking (A3). */
  private bodyStep(dt: number, c: Config, outdoor: number, rained: boolean) {
    const b = this.body
    const t = this.traits(c)
    if (rained) b.wet = 1
    // Löyly waves arrive at the head a moment after the pour.
    while (this.waves.length && this.waves[0].at <= this.time) {
      const w = this.waves.shift()!
      b.burst += w.amount
      if (w.amount > 4) this.events.push({ kind: 'wave', value: w.amount })
    }
    stepBody(b, this.exposure(c, outdoor), t, dt)
    if (c.peaceful) {
      b.core = clamp(b.core, 36.8, 37.6)
      b.skin = b.prevSkin = clamp(b.skin, 30, 39)
      b.warmth = clamp(b.warmth, 0.35, 0.72)
      b.shiv = b.shock = b.strain = b.sweatL = 0
    }
    this.wetSkin = b.wet
    this.cold = c.exposureRisk ? b.strain : 0
    this.underwater = this.diving ? this.underwater + dt : 0
    const water = this.bathing
      ? this.tubWater
      : this.swimming
        ? this.waterTemp(c)
        : null
    this.plungeTime = water !== null && water <= 15 ? this.plungeTime + dt : 0
    const round = updateTracker(this.tracker, {
      dt,
      indoors: !this.outdoors,
      air: this.air,
      core: b.core,
      skin: b.skin,
      limit: heatLimit(t),
      warmth: b.warmth,
      dTs: b.dTs,
      water,
      heatDose: b.heatDose,
      coldDose: b.coldDose,
      strain: b.strain,
      glow: b.glow,
    })
    if (round) {
      this.events.push({ kind: 'round', round, index: this.tracker.done - 1 })
      this.record('round')
    }
    if (this.events.length > 24) this.events.splice(0, this.events.length - 24)
  }
  /** The original single-number warmth and flat chill (bodyModel = false). */
  private legacyBody(dt: number, c: Config, outdoor: number, rained: boolean) {
    const source = this.bathing
      ? this.tubWater * 1.85
      : this.swimming
        ? 0
        : this.outdoors
          ? outdoor
          : this.air - (this.kneeling ? 18 : this.lowSeat ? 12 : 0)
    const target =
      clamp((source + 5) / 96) * (this.hat && !this.outdoors ? 0.82 : 1)
    this.legacyHeat +=
      (target - this.legacyHeat) *
      (1 -
        Math.exp(-dt * (this.swimming ? 0.24 : this.bathing ? 0.085 : 0.028)))
    // Exposure is accelerated for play. A wet player cools faster in wind.
    if (this.bathing || this.swimming || rained) this.wetSkin = 1
    else
      this.wetSkin = Math.max(
        0,
        this.wetSkin -
          dt * (this.outdoors ? 0.004 : this.air > 55 ? 0.053 : 0.013),
      )
    const chill = this.swimming
      ? 0.049
      : this.bathing
        ? (24 - this.tubWater) * 0.0019
        : this.outdoors
          ? (9 - outdoor) * 0.00034 * (1 + 1.12 * this.wetSkin)
          : (14.3 - this.air) * 0.00053
    this.cold = c.exposureRisk ? clamp(this.cold + dt * chill) : 0
  }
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
  stoneTempAt(x: number, z: number) {
    const cell = this.grid.cellAt(x, z)
    return cell < 0 ? this.stones : this.grid.cellTemp(cell, this.stones)
  }
  /** Pending water-on-stone event for the renderer, cleared by whoever consumes it. */
  hiss: {
    power: number; evaporated: number; temp: number; cell?: number
    snow?: { x: number; z: number; mix: Mix }
  } | null = null
  /** Aroma concentration of each ingredient as smelled with the head at `headY`. */
  smellAt(headY: number) {
    return exposureOf(this.aromas, headY)
  }
  vapour = 7
  get film() {
    return this.grid.sleeping ? 0 : this.grid.totalFilm
  }
  /** Whole-pile callers can seed a film without knowing individual cells. */
  set film(ml: number) {
    const g = this.grid
    g.film.fill(0)
    if (ml > 0) g.spread(g.cx, g.cz, ml, 12, this.stones)
  }
  steam = 0
  ceilingSteam = 0
  condensation = 0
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
  woodScent: Mix = {}
  private scentInterval = 0
  /** Colour swirl in the bucket after an additive lands, 0..1 */
  swirl = 0
  pourAge = 10
  /** Per-stone heat grid; boils the water that lands on each stone. */
  readonly #grid = new StoneGrid()
  get grid() {
    return this.#grid
  }
  /** ml that reached the stones this step from the steered stream. */
  private hitAdd = 0
  /** ml that flashed off the hot steel body this step. */
  private steelBoil = 0
  /** True while a steered pour is emptying the ladle. */
  steering = false
  private hissAt = -1
  /** Where the steam rises from (boil-weighted stone centroid). */
  steamX = 0
  steamZ = 0
  woodAge = 10
  matchAge = 10
  refillAge = 10
  amount = 0
  infusion = 0
  lastVapor = 0
  snowVapor = 0
  /** Quick pass-through door vent: loses a modest puff of steam & warmth instead of airing the whole room. */
  quickDoorVent(c: Config) {
    const { outdoor } = sky(c)
    this.ceilingSteam *= 0.86
    this.mist *= 0.84
    this.steam *= 0.85
    this.vapour = Math.max(4, this.vapour * 0.9)
    this.air += (outdoor - this.air) * 0.065
    this.oxygen = Math.min(1, this.oxygen + 0.16)
    this.doorPuff = 0.85
  }
  get fireState() {
    if (this.lit) return this.fuel < 0.25 ? 'Dying down' : 'Burning'
    if (this.fuel > 0) return this.woodAge < 1.04 ? 'Loading' : 'Ready to light'
    return this.hasBurned ? 'Fire out' : 'Empty'
  }
  get fireboxLoad() {
    return Math.max(0, this.fuel - (this.woodAge < 0.82 ? this.loadingFuel : 0))
  }
  private burnRate(fuel: number, draft: number) {
    return (
      (0.42 + draft * 0.93) *
      clamp(fuel * 4, 0.25, 1) *
      clamp(0.79 + fuel * 0.15, 0, 1.12) *
      gradeBurn(this.fuelGrade)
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
    if (this.death) return 'Start a new session'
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
      if (this.transfer === 'sauna' || this.transfer === 'saunaQuick') return 'Loading firewood'
      if (this.lit) return 'The stove is already burning'
      if (this.fuel <= 0.01) return 'Add firewood first'
      if (this.woodAge < 1.04) return 'Loading firewood'
      this.lit = true
      this.hasBurned = true
      this.record('ignite')
      this.matchAge = 0
      return 'Kindling lit'
    }
    if (a === 'wood') {
      if (this.transfer || this.woodAge < 1.1) return ''
      if (this.fuel > 4.01) return 'The firebox is full'
      if (rules(c).finiteWood) {
        if (!this.rack)
          return rules(c).stockedRack
            ? 'Rack empty · fetch logs from the woodpile'
            : 'Split wood outside and stock the rack'
      }
      const piece = this.rackPieces.pop() ?? stockLog
      this.loadFuel(piece)
      this.woodAge = 0
      return piece.kindling ? 'Kindling added' : 'Birch log added'
    }
    if (a === 'refill') {
      if (this.pourAge < 2.1) return 'Wait for the ladle'
      if (this.water >= 2000) return 'Bucket full'
      if (this.refillAge < 1.5) return 'Filling bucket'
      const gather = rules(c).gatherWater
      if (gather && this.melted < 1)
        return this.snow
          ? 'Waiting for snow to melt'
          : 'Gather water by the porch'
      this.refillLeft = Math.min(
        2000 - this.water,
        gather ? Math.floor(this.melted) : 2000,
      )
      if (gather) this.melted -= this.refillLeft
      this.refillAge = 0
      return 'Filling bucket'
    }
    if (this.pourAge < 2.2 || this.refillAge < 1.5) return ''
    if (!this.loaded && !this.water) return 'Refill the bucket'
    this.ripple = 1
    this.amount = this.loaded || Math.min(c.dose, this.water)
    if (this.loaded) this.pourMix = this.loadedMix
    else {
      this.pourMix = this.splash(
        take(this.bucketMix, this.amount / this.water),
        c,
      )
      this.water -= this.amount
    }
    this.loadedMix = {}
    this.steering = false
    this.pourAge = 0
    this.infusion = dominant(this.pourMix)
    this.loaded = 0
    if (this.stones >= 130 && this.air >= 65 && this.air <= 95) this.streak++
    const blend = describe(this.pourMix)
    return this.stones < 100
      ? 'Stones still warming'
      : (this.strength(this.pourMix) > 1.8 ? 'Strong · ' : '') +
          (blend ? blend + ' · ' : '') +
          Math.round(this.amount) +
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
    this.potLadle = false
    this.ripple = 1
    this.loaded = Math.min(c.dose, this.water)
    this.loadedMix = this.splash(
      take(this.bucketMix, this.loaded / this.water),
      c,
    )
    this.water -= this.loaded
    return this.loaded
  }
  /** Return a full ladle to the bucket. */
  unscoop() {
    if (!this.loaded) return
    this.ripple = 1
    if (this.potLadle) {
      this.pot.water += this.loaded
      addMix(this.pot.mix, this.loadedMix)
      this.potLadle = false
    } else {
      this.water = Math.min(2000, this.water + this.loaded)
      addMix(this.bucketMix, this.loadedMix)
    }
    this.steering = false
    this.loaded = 0
    this.loadedMix = {}
  }
  /** Steered pour: take ml out of the ladle. Returns ml actually poured. */
  pourFrom(ml: number) {
    if (this.paused || this.loaded <= 0 || ml <= 0) return 0
    if (!this.steering) {
      // First water out of this ladle: it perfumes the air like a scripted pour.
      this.steering = true
      this.pourMix = { ...this.loadedMix }
      this.infusion = dominant(this.pourMix)
      this.amount = this.loaded
      this.ripple = 1
    }
    const out = Math.min(ml, this.loaded)
    const fraction = 1 - out / this.loaded
    for (const id in this.loadedMix) this.loadedMix[id] *= fraction
    this.loaded -= out
    if (!this.loaded) this.finishSteer()
    return out
  }
  /** The steered ladle is empty (or put back): close the pour. */
  finishSteer() {
    if (!this.steering) return
    this.steering = false
    this.loaded = 0
    this.loadedMix = {}
    if (this.stones >= 130 && this.air >= 65 && this.air <= 95) this.streak++
  }
  /** A parcel of the steered stream landed somewhere. */
  pourHit(kind: number, cell: number, ml: number) {
    if (kind === HIT_STONE) {
      this.grid.addWater(cell, ml)
      this.hitAdd += ml
      const T = this.grid.cellTemp(cell, this.stones)
      if (T > 100 && this.time - this.hissAt > 0.15) {
        this.hissAt = this.time
        this.hiss = { power: clamp((T - 98) / 90) * 0.45, evaporated: ml * 12, temp: T, cell }
      }
    } else if (kind === HIT_STEEL) {
      const hot = clamp((this.stones * 0.6 - 100) / 120)
      this.steelBoil += ml * hot * 0.6
      this.wet = clamp(this.wet + (ml * (1 - hot)) / 400)
    } else if (kind === HIT_BUCKET) {
      this.water = Math.min(2000, this.water + ml)
      this.ripple = 1
    } else this.wet = clamp(this.wet + ml / 300)
  }
  /** Add one unit (a drop) of an additive to the bucket. */
  dose(id: string, amount = 1) {
    const item = ingredient(id)
    if (!item || item.kind !== 'oil' || this.paused) return false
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
  /** The felt löyly wave: steam reaches the head 0.8 s + 0.6 s/m later. */
  private pushWave(boiled: number, vol: number, c: Config) {
    const { sx, sz } = stoveLayout(c)
    const h = this.head
    const dist = Math.hypot(h.x - sx, h.y - 1.1, h.z - sz)
    const at = this.time + 0.8 + 0.6 * dist
    const amount = ((boiled * 3.4) / vol) * 6 * c.loylyBite
    const last = this.waves[this.waves.length - 1]
    if (last && Math.abs(last.at - at) < 0.15) last.amount += amount
    else if (this.waves.length < 6) this.waves.push({ at, amount })
    else this.waves[this.waves.length - 1].amount += amount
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
    if (this.transfer !== 'sauna' && this.transfer !== 'saunaQuick') this.woodAge += dt
    this.matchAge += dt
    this.refillAge += dt
    if (this.refillLeft > 0) {
      const amount = Math.min(this.refillLeft, dt * 1600)
      this.water = Math.min(2000, this.water + amount)
      this.refillLeft -= amount
      this.ripple = 1
    }
    const { outdoor } = sky(c),
      vol = roomVolume(c)
    this.surroundings(dt, c, outdoor)
    if (this.death) return
    const vent = this.doorOpen ? 1 : c.vent
    // Accelerated thermal model. Combustion, masonry, room and wood lining have separate time constants.
    const airflow = this.hatchOpen ? 1.18 + 0.18 * c.draft + 0.22 * Number(this.doorOpen) : 1
    const rate = this.lit
      ? this.burnRate(this.fuel, c.draft) * airflow
      : 0
    this.burn += (rate - this.burn) * (1 - Math.exp(-dt * 1.35))
    if (!c.peaceful) this.fuel = Math.max(0, this.fuel - (dt * rate) / 83)
    if (this.fuel < 0.001) {
      this.fuel = 0
      this.lit = false
    }
    // Green fuel gives off a quarter dose of smoke per log burned.
    this.woodSmoke += 0.25 * this.fuelGreen * rate * dt / 83
    // Emit in puffs above the aroma decay cutoff, independent of frame rate.
    if (this.woodSmoke >= 0.002 || (this.woodSmoke && !this.lit)) {
      this.addSmoke(this.woodSmoke, c)
      this.woodSmoke = 0
    }
    const heat = 1 - 0.15 * this.fuelGreen + 0.03 * clamp((this.fuelGrade - 0.6) / 0.4) * (1 - this.fuelGreen)
    const transfer = (this.stones - this.air) * 0.019
    this.stones +=
      dt *
      (this.burn * 11 * heat - transfer * 1.85 - (this.stones - this.wall) * 0.006)
    this.wall +=
      dt * ((this.air - this.wall) * 0.027 - (this.wall - outdoor) * 0.003)
    const losses =
      (0.009 + 0.018 * vent + (this.doorOpen ? 0.052 : 0)) *
        (this.air - outdoor) +
      0.036 * (this.air - this.wall)
    this.air +=
      dt *
      ((this.fire * 3 + this.burn * 1.85 + transfer * 0.5) *
        Math.pow(46 / vol, 0.52) -
        losses * (this.lit ? 1 : 0.4) -
        Math.pow(Math.max(0, this.air - 62) / 23, 2) * 1.69)
    // Integrate the ladle outflow over this time step. A shallow film boils off, excess drains.
    const flow = (t: number) => smooth((t - 0.86) / 0.73)
    let add = this.amount * (flow(this.pourAge + dt) - flow(this.pourAge)),
      boiled: number
    const hissed = this.pourAge < 0.92 && this.pourAge + dt >= 0.92
    this.pourAge += dt
    // The ladle water reaches the stones: tell the renderer to burst into steam.
    if (hissed && this.amount > 0 && this.stones > 100)
      this.hiss = {
        power: clamp((this.stones - 98) / 90) * Math.sqrt(this.amount / 200),
        evaporated: this.amount,
        temp: this.stones,
      }
    {
      // Input preferences never change the heat simulation or orphan in-flight parcels.
      // Per-stone heat grid: the scripted pour lands near the front of the pile,
      // the steered stream wherever it hits. Each stone boils by its own heat.
      const { sx, sz } = stoveLayout(c)
      this.grid.setCentre(sx, sz)
      if (add > 0) this.grid.spread(sx + 0.06, sz - 0.1, add, 12, this.stones)
      add += this.hitAdd
      this.hitAdd = 0
      boiled = (this.grid.sleeping ? 0 : this.grid.step(dt, this.stones, this.lit)) + this.steelBoil
      this.steelBoil = 0
      if (this.grid.boilRate > 0.5) {
        this.steamX = this.grid.steamX
        this.steamZ = this.grid.steamZ
      } else {
        this.steamX += (sx - this.steamX) * (1 - Math.exp(-dt * 0.5))
        this.steamZ += (sz - 0.15 - this.steamZ) * (1 - Math.exp(-dt * 0.5))
      }
    }
    // Keep gentle pot vapour independent of the last ladle and its scorch rule.
    const stoneBoil = boiled
    const simmer = this.pot.step(dt, this.stones, this.pot.location === 'porch' ? outdoor : this.air, this.aromas)
    const snow = this.pot.steamBalls(dt, this.stones, this.aromas)
    this.snowVapor = snow.amount / dt
    boiled += simmer + snow.amount
    if (simmer + snow.amount > 0) {
      const { sx, sz } = stoveLayout(c)
      if (snow.hiss) {
        const { amount, x, z, mix } = snow.hiss
        this.hiss = {
          power: 0.65 * clamp((this.stones - 100) / 90) * Math.sqrt(amount / ballSize),
          evaporated: amount, temp: this.stones,
          snow: { x: sx + x, z: sz + z, mix },
        }
      }
      this.steamX = sx + ((this.steamX - sx) * stoneBoil - 0.32 * simmer + snow.x) / boiled
      this.steamZ = sz + ((this.steamZ - sz) * stoneBoil + 0.14 * simmer + snow.z) / boiled
    }
    this.stones -= boiled * 0.147 + add * 0.012 * clamp((this.stones - 20) / 80)
    this.vapour +=
      (boiled * 3.4) / vol +
      (7 - this.vapour) *
        dt *
        (0.009 + c.vent * 0.036 + (this.doorOpen ? 0.12 : 0))
    if (this.humidity >= 100) this.vapour *= Math.exp(-dt * 0.3)
    this.lastVapor = boiled / dt
    if (boiled > 0 && c.bodyModel && c.loylyBite > 0) this.pushWave(boiled, vol, c)
    // Cold droplets make a denser visible veil without multiplying humidity or heat.
    const fog = snow.amount * 1.65 / (1 + 0.35 * (this.ceilingSteam + this.mist))
    this.steam =
      this.steam * Math.exp(-dt * (0.25 + vent * 0.42)) + (boiled + fog) / 185
    // The local jet carries vapour upward. It spreads across the ceiling
    // before mixing into the slower, room-wide suspended droplet layer.
    const exhaust =
      0.009 + 0.027 * vent + 0.125 * vent ** 3 + (this.doorOpen ? 0.22 : 0)
    const source = (this.steam * 0.25 * dt * 46) / vol
    this.ceilingSteam += source
    if (boiled > 0) this.record('steam')
    const mixed =
      this.ceilingSteam * (1 - Math.exp(-dt * (0.115 + 0.08 * vent)))
    this.ceilingSteam =
      (this.ceilingSteam - mixed) * Math.exp(-dt * exhaust * 1.4)
    this.mist = (this.mist + mixed) * Math.exp(-dt * exhaust)
    const dew = clamp(
      (this.steam * 0.35 + this.ceilingSteam * 0.35 + this.mist * 0.32) *
        clamp((this.air - outdoor) / 55),
    )
    this.condensation +=
      (dew - this.condensation) *
      (1 -
        Math.exp(
          -dt * (dew > this.condensation ? 0.74 : this.doorOpen ? 0.17 : 0.024),
        ))
    this.wet = clamp(this.wet * Math.exp(-dt * 0.23) + add / 190)
    const carried = total(this.pourMix)
    if (stoneBoil > 0 && carried > 0) {
      // Each additive perfumes the air in proportion to its share of the pour.
      const gain = (stoneBoil / 170) * this.strength(this.pourMix)
      if (c.aromaHeatResponse) {
        // Hot stones bloom the oil; overheated ones (>220 C) scorch part of it into tar.
        const { out, tar } = pourYield(this.pourMix, gain, this.stones)
        addMix(this.aromas, out)
        if (tar > 0) {
          this.aromas.tar = Math.min(1.4, (this.aromas.tar || 0) + tar)
          if (tar > 0.002) {
            this.lastScorchAt = this.time
            if (this.time - this.scorchNoticeAt >= 12) {
              this.scorchNoticeAt = this.time
              this.events.push({ kind: 'scorch', temp: this.stones })
            }
          }
        }
      } else addMix(this.aromas, this.pourMix, gain / carried)
    }
    if (c.woodMemory && (this.scentInterval += dt) >= 1) {
      // Only oils linger in the timber. Keep smoke and sickness independent.
      // Exchange once a second so faint re-emissions survive decayMix's cutoff.
      const step = this.scentInterval
      this.scentInterval = 0
      for (const { id } of ingredients) {
        const air = this.aromas[id] || 0
        const wood = this.woodScent[id] || 0
        if (!air && !wood) continue
        const absorbed = air * (1 - Math.exp(-.03 * step))
        const released = wood * (1 - Math.exp(-.002 * step))
        this.woodScent[id] = wood + absorbed - released
        this.aromas[id] = air - absorbed + released
      }
    }
    if (c.aromaRealism)
      decayMix(this.aromas, dt, { vent, door: this.doorOpen })
    else
      decay(
        this.aromas,
        Math.exp(-dt * (0.03 + vent * 0.07 + (this.doorOpen ? 0.24 : 0))),
      )
    this.scent = clamp(total(this.aromas))
    this.scentId = dominant(this.aromas)
  }
}
