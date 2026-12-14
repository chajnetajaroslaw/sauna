// Log-chopping rules: billets, wind-up power, aim, strike outcomes, injury and
// the stuck-axe wiggle. Pure: no Babylon, RNG injected so tests can seed it.

export type Difficulty = 0 | 1 | 2
export type ChopPhase = 'idle' | 'set' | 'windup' | 'swing' | 'stuck' | 'recover'
export type Outcome = 'perfect' | 'clean' | 'ragged' | 'stuck' | 'glance' | 'miss'
export type Rng = () => number

export type Billet = {
  /** A split half may be worked once more, into two smaller sticks. */
  half?: boolean
  /** 0.11..0.17 m */
  radius: number
  /** 0.32..0.42 m */
  length: number
  /** 0.7 spruce .. 1.0 birch .. 1.45 oak */
  hard: number
  /** 0 seasoned .. 1 green */
  moisture: number
  /** 0..3 */
  knots: number
  /** 0..1 straightness; crooked grain deflects the blade */
  grain: number
  /** Visible check across the end grain: the ideal strike line (rad). */
  crackAngle: number
  /** Ideal strike point, offset from the centre (m), away from knots. */
  sweet: { x: number; z: number }
  /** Knot spots on the end grain (m offsets, radius m). */
  spots: { x: number; z: number; r: number }[]
  /** Earlier bites crack the round: lowers the energy a split needs. */
  damage: number
  species: 'Spruce' | 'Birch' | 'Pine' | 'Oak'
}

export type Firewood = {
  grade: number
  moisture: number
  kindling?: boolean
  /** Original billet data retained for the optional second split. */
  half?: Billet
}

export const stockLog: Firewood = { grade: 0.6, moisture: 0 }
export const fuelValue = (piece: Firewood) => piece.kindling ? 0.55 : 1

export function splitPiece(b: Billet, grade: number): Firewood {
  if (b.half) return { grade, moisture: b.moisture, kindling: true }
  const radius = b.radius * 0.7
  const half: Billet = {
    ...b, half: true, radius, damage: 0,
    sweet: { x: 0, z: 0 },
    crackAngle: (b.crackAngle + Math.PI / 2) % Math.PI,
    spots: b.spots.filter(k => Math.hypot(k.x, k.z) + k.r < radius),
  }
  half.knots = half.spots.length
  return { grade, moisture: b.moisture, half }
}

const clamp = (n: number, min = 0, max = 1) => Math.min(max, Math.max(min, n))
const smooth = (x: number) => {
  const a = clamp(x)
  return a * a * (3 - 2 * a)
}

/** One impairment reading for every chop rule: the control impairment (drink, heat,
 * fatigue) when the body model provides it, else a plain alcohol curve. */
export function impairOf(s: { alcohol: number; impair?: number; impairControl?: number }) {
  const v = s.impairControl ?? s.impair
  return clamp(typeof v === 'number' && Number.isFinite(v) ? v : (s.alcohol - 0.15) / 0.85)
}

/** Small deterministic RNG (mulberry32). */
export function seeded(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function makeBillet(rng: Rng, difficulty: Difficulty): Billet {
  const r = rng
  const pick = r()
  let species: Billet['species'] = 'Birch',
    hard = 1,
    moisture = 0,
    knots = 0,
    grain = 1
  if (difficulty === 0) {
    species = 'Birch'
    hard = 0.92 + 0.1 * r()
    moisture = 0.05 * r()
  } else if (difficulty === 1) {
    species = pick < 0.45 ? 'Birch' : pick < 0.8 ? 'Spruce' : 'Pine'
    hard = species === 'Birch' ? 0.95 + 0.1 * r() : species === 'Spruce' ? 0.72 + 0.1 * r() : 0.85 + 0.1 * r()
    moisture = 0.35 * r() * r()
    knots = r() < 0.3 ? 1 : 0
    grain = 0.8 + 0.2 * r()
  } else {
    species = pick < 0.3 ? 'Birch' : pick < 0.55 ? 'Spruce' : pick < 0.75 ? 'Pine' : 'Oak'
    hard =
      species === 'Oak'
        ? 1.3 + 0.15 * r()
        : species === 'Birch'
          ? 0.95 + 0.12 * r()
          : species === 'Spruce'
            ? 0.72 + 0.12 * r()
            : 0.85 + 0.12 * r()
    moisture = r() < 0.35 ? 0.5 + 0.5 * r() : 0.3 * r()
    knots = Math.floor(r() * 4)
    grain = 0.45 + 0.55 * r()
  }
  const radius = difficulty === 0 ? 0.14 + 0.012 * r() : 0.11 + 0.06 * r()
  const length = 0.32 + 0.1 * r()
  const crackAngle = r() * Math.PI
  const spots: Billet['spots'] = []
  for (let i = 0; i < knots; i++) {
    const a = r() * Math.PI * 2,
      d = radius * (0.35 + 0.45 * r())
    spots.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, r: 0.012 + 0.012 * r() })
  }
  // The sweet point sits on the crack, nudged off-centre and away from knots.
  let along = (r() - 0.5) * radius * (difficulty === 0 ? 0.1 : 0.45)
  const ca = Math.cos(crackAngle),
    sa = Math.sin(crackAngle)
  for (const k of spots) {
    const t = k.x * ca + k.z * sa
    if (Math.abs(t - along) < 0.04) along += t > along ? -0.04 : 0.04
  }
  along = clamp(along, -radius * 0.4, radius * 0.4)
  return {
    radius,
    length,
    hard,
    moisture,
    knots,
    grain,
    crackAngle,
    sweet: { x: ca * along, z: sa * along },
    spots,
    damage: 0,
    species,
  }
}

/** Sweet band per difficulty: Casual, Skilled, Master. */
export const BANDS: readonly (readonly [number, number])[] = [
  [0.45, 1.0],
  [0.7, 0.92],
  [0.76, 0.88],
]
/** Aim error that zeroes accuracy (m). */
export const ERR_MAX = [0.18, 0.085, 0.055]
/** Seconds from rest to full charge. */
export const T_CHARGE = 0.95
/** Holding past this, the arm gives out and the swing releases by itself. */
export const T_GIVE = 1.25

/** Charge after holding the wind-up for `t` seconds (ease-out, then overswing). */
export function chargeAt(t: number) {
  if (t <= T_CHARGE) {
    const u = t / T_CHARGE
    return 1 - (1 - u) * (1 - u)
  }
  return 1 + (t - T_CHARGE) * 0.8
}

/**
 * Effective sweet band. Drink narrows it around its centre, a rhythm streak
 * widens it a little (0.02 per combo step, capped).
 */
export function bandFor(d: Difficulty, combo = 0, impair = 0): [number, number] {
  const [lo, hi] = BANDS[d]
  const mid = (lo + hi) / 2
  const half = ((hi - lo) / 2) * (1 - 0.5 * clamp(impair)) + 0.01 * Math.min(combo, 4)
  return [Math.max(0.05, mid - half), Math.min(d === 0 ? 1 : 0.98, mid + half)]
}

/**
 * Power 0..1.2: linear below the band, 1..1.2 inside it (peak at its centre),
 * falling off above it and harder still on an overswing.
 */
export function powerScore(charge: number, band: readonly [number, number]) {
  const [lo, hi] = band
  if (charge < lo) return clamp(charge / lo) * 0.92
  if (charge <= hi) {
    const mid = (lo + hi) / 2,
      half = Math.max(1e-6, (hi - lo) / 2)
    return 1 + 0.2 * (1 - Math.abs(charge - mid) / half)
  }
  const over = charge - hi
  return Math.max(0.35, 1 - over * 1.6 - Math.max(0, charge - 1) * 1.2)
}

/** Grain-aware accuracy: error along the crack line is forgiven more than across it. */
export function aimError(errAlong: number, errAcross: number) {
  return Math.hypot(errAlong * 0.6, errAcross)
}

export function strikeScore(
  charge: number,
  errAlong: number,
  errAcross: number,
  _b: Billet | null,
  d: Difficulty,
  band: readonly [number, number] = BANDS[d],
) {
  const p = powerScore(charge, band)
  const e = aimError(errAlong, errAcross)
  const a = 1 - smooth(e / ERR_MAX[d])
  return p ** 0.8 * a
}

/** Energy the billet needs to split (Q_split). */
export function splitNeed(b: Billet) {
  return (
    (b.half ? 0.5 : 1) *
    (0.3 + 0.05 * b.knots) *
    b.hard *
    (1 + 0.35 * b.moisture) *
    (1 + 0.15 * (1 - b.grain)) *
    (1 - 0.3 * clamp(b.damage))
  )
}

/** Split quality 0..1 (feeds the firewood grade / burn rate). */
export function gradeFor(outcome: Outcome, b: Billet, rng: Rng = Math.random) {
  const clean =
    outcome === 'perfect' ? 1 : outcome === 'clean' ? 0.72 + 0.2 * rng() : outcome === 'ragged' ? 0.35 + 0.2 * rng() : 0
  return clamp(0.35 + 0.6 * clean - 0.4 * b.moisture + (outcome === 'perfect' ? 0.1 : 0))
}

export type StrikeInput = {
  charge: number
  /** Aim point on the end grain, relative to the billet centre (m). */
  aimX: number
  aimZ: number
  billet: Billet
  difficulty: Difficulty
  combo?: number
  impair?: number
  fatigue?: number
  rng?: Rng
}
export type Strike = {
  outcome: Outcome
  q: number
  need: number
  power: number
  err: number
  grade: number
}

export function resolveStrike(i: StrikeInput): Strike {
  const rng = i.rng ?? Math.random
  const b = i.billet,
    d = i.difficulty,
    impair = clamp(i.impair ?? 0),
    fatigue = clamp(i.fatigue ?? 0),
    combo = i.combo ?? 0
  const band = bandFor(d, combo, impair)
  // Drink and tired arms make power weaker and less consistent.
  const shaky = 1 - impair * (0.12 + 0.22 * rng()) - fatigue * 0.12
  const power = powerScore(i.charge, band) * shaky * (1 + 0.05 * Math.min(combo, 4))
  const need = splitNeed(b)
  const dx = i.aimX - b.sweet.x,
    dz = i.aimZ - b.sweet.z
  const ca = Math.cos(b.crackAngle),
    sa = Math.sin(b.crackAngle)
  const along = dx * ca + dz * sa,
    across = -dx * sa + dz * ca
  const err = aimError(along, across)
  if (Math.hypot(i.aimX, i.aimZ) > b.radius + 0.03)
    return { outcome: 'miss', q: 0, need, power, err, grade: 0 }
  const q = Math.max(0, power) ** 0.8 * (1 - smooth(err / ERR_MAX[d]))
  const outcome: Outcome =
    q >= 1.7 * need && err < 0.02
      ? 'perfect'
      : q >= 1.25 * need
        ? 'clean'
        : q >= need
          ? 'ragged'
          : q >= 0.55 * need
            ? 'stuck'
            : 'glance'
  return { outcome, q, need, power, err, grade: gradeFor(outcome, b, rng) }
}

/**
 * Aim sway on the block plane (m). Lissajous drift that grows with fatigue,
 * drink and cold, and calms when the player holds still.
 */
export function aimSway(t: number, fatigue: number, impair: number, cold: number, steady = 0) {
  const amp = Math.max(
    0.004,
    0.01 + 0.04 * clamp(fatigue) + 0.055 * clamp(impair) + 0.02 * clamp(cold) - 0.012 * clamp(steady),
  )
  // Drunk sway also wanders slowly, not just around the point.
  const drift = 0.5 * clamp(impair)
  return {
    x: amp * (Math.sin(t * 2 * Math.PI * 1.7) + drift * Math.sin(t * 0.9 + 1.3)),
    z: amp * (Math.sin(t * 2 * Math.PI * 2.3 + 0.7) + drift * Math.cos(t * 0.7)),
    amp,
  }
}

export type Placement = { stability: number; state: 'flat' | 'wobble' | 'topple' }
/** How a round sits when set down `offset` m off the block centre. */
export function placeStability(
  offset: number,
  b: Pick<Billet, 'grain'>,
  d: Difficulty,
  steady = 0,
  impair = 0,
): Placement {
  if (d === 0) return { stability: 1, state: 'flat' }
  const stability =
    1 - Math.abs(offset) / 0.14 - 0.25 * (1 - b.grain) + 0.2 * clamp(steady) - 0.35 * clamp(impair)
  return { stability, state: stability >= 0.25 ? 'flat' : stability >= 0 ? 'wobble' : 'topple' }
}

export type InjuryMode = 0 | 1 | 2
export type Wound = { wounded: boolean; severity: number; kind: '' | 'graze' | 'cut' | 'deep'; site: '' | 'shin' | 'hand' }
export type InjuryInput = {
  outcome: Outcome
  /** Horizontal distance from the player to the block centre (m). */
  dist: number
  fatigue: number
  impair: number
  mode: InjuryMode
  difficulty: Difficulty
  q: number
  need: number
  power: number
  rng: Rng
}
/** Probability that this strike cuts you (0 when injury is off or Casual). */
export function injuryChance(i: Omit<InjuryInput, 'rng' | 'q' | 'need' | 'power'>) {
  if (!i.mode || i.difficulty === 0) return 0
  const stance = clamp((0.85 - i.dist) / 0.3)
  const kick = i.outcome === 'glance' ? 1 : i.outcome === 'miss' ? 0.8 : i.outcome === 'stuck' ? 0.1 : 0
  return clamp(
    kick *
      (0.015 + 0.5 * stance) *
      (1 + 0.8 * clamp(i.fatigue)) *
      (1 + 1.2 * clamp(i.impair)) *
      (i.mode === 2 ? 1.4 : 1),
  )
}
export function rollInjury(i: InjuryInput): Wound {
  const none: Wound = { wounded: false, severity: 0, kind: '', site: '' }
  const p = injuryChance(i)
  if (!p || i.rng() >= p) return none
  let severity = clamp(
    (0.25 + 0.75 * clamp((i.need - i.q) / Math.max(1e-6, i.need))) *
      clamp(i.power, 0.3, 1.2) *
      (1 + 0.6 * clamp(i.impair)),
  )
  if (i.mode === 1) severity = Math.min(severity, 0.55)
  const kind = severity < 0.25 ? 'graze' : severity < 0.6 ? 'cut' : 'deep'
  return { wounded: true, severity, kind, site: i.outcome === 'stuck' || i.rng() < 0.3 ? 'hand' : 'shin' }
}
/** Bleed rate (blood fraction per second) for a wound of this severity. */
export function bleedFromSeverity(sev: number) {
  return sev < 0.25 ? 0.004 : sev < 0.6 ? 0.012 : 0.03
}

/**
 * Stuck axe: only direction reversals of the mouse count (sum of |dx| of the
 * stroke that just ended), so a one-way drag never frees it.
 */
export class Wiggle {
  progress = 0
  time = 0
  private dir = 0
  private stroke = 0
  /** Harder wood takes longer. */
  hard = 1
  constructor(hard = 1) {
    this.hard = hard
  }
  reset(hard = 1) {
    this.progress = 0
    this.time = 0
    this.dir = 0
    this.stroke = 0
    this.hard = hard
  }
  /** Feed a mouse delta in px. Returns true once the axe comes free. */
  feed(dx: number, leverage = 1) {
    if (!dx) return this.progress >= 1
    const sign = Math.sign(dx)
    if (this.dir && sign !== this.dir) {
      this.progress += (Math.min(this.stroke, 160) / 900) * leverage / (1 + 0.6 * (this.hard - 1))
      this.stroke = 0
    }
    this.dir = sign
    this.stroke += Math.abs(dx)
    return this.progress >= 1
  }
  /** Advance time. After 8 s the player can always yank it out. */
  step(dt: number) {
    this.time += dt
    return this.time >= 8
  }
}

/** Stamina model for the axe arm. */
export function swingCost(charge: number) {
  return 0.07 + 0.05 * clamp(charge, 0, 1.25)
}
export function staminaRegen(env: { indoors: boolean; air: number; cold: number }) {
  return 0.1 * (env.indoors && env.air > 70 ? 0.5 : 1) * (env.cold > 0.5 ? 0.7 : 1)
}

export const OUTCOME_TEXT: Record<Outcome, string> = {
  perfect: 'Perfect split',
  clean: 'Clean split',
  ragged: 'Ragged split',
  stuck: 'Stuck! · wiggle the mouse',
  glance: 'Glanced off',
  miss: 'Missed the round',
}
