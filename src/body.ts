// Two-node thermoregulation (a simplified Gagge model) for the player's body.
// Pure: no Babylon, no DOM, so it runs under Node tests. See IDEAS.md A1/A2.
//
// Units: temperatures °C, fluxes W/m² of body surface (reference body 75 kg,
// 1.9 m²). The body runs on its own clock: `dtGame × timeScale` physiological
// seconds per step, so a 2-3 game-minute round is a real 10-15 minute round.

export type BodyState = {
  /** Core temperature, °C. */
  core: number
  /** Mean skin temperature, °C. */
  skin: number
  /** Skin temperature at the previous step, for dTs/dt. */
  prevSkin: number
  /** Litres sweated this session (dehydration). */
  sweatL: number
  /** 0..1 external water film on the skin (bathing, swimming, rain). */
  wet: number
  /** K·min (physiological) of core above 37.2 °C. Accumulates; the round tracker diffs it. */
  heatDose: number
  /** Decaying recent-cold integral (drives glow and cold XP). */
  coldDose: number
  /** 0..1 warm rebound after a cold plunge. */
  glow: number
  /** 0..1 cold strain (hypothermia / cold incapacitation). Feeds `Sauna.cold`. */
  strain: number
  /** 0..1 cold-shock response on entering cold water; decays fast. */
  shock: number
  /** g/m³ extra vapour at the head from a recent löyly (the felt wave). */
  burst: number
  // Diagnostics from the last step, for the HUD and cues.
  /** Löyly bite: condensation heat gained by the skin, W/m². */
  cond: number
  /** Sweat secretion, W/m² equivalent. */
  esw: number
  /** Shivering thermogenesis, W/m². */
  shiv: number
  /** Skin rate of change, K per physiological minute. */
  dTs: number
  /** Dry heat gained from the environment, W/m². */
  qEnv: number
  /** Perceived warmth 0..1 (the HUD "Warmth"). */
  warmth: number
}

export type Exposure = {
  kind: 'air' | 'water'
  /** °C air at head level, or water. */
  temp: number
  /** °C mean radiant temperature (air only). */
  radiant: number
  /** g/m³ absolute humidity at the head (room vapour + burst). */
  vapour: number
  /** W/m²K convective coefficient (air) or the water h. */
  hc: number
  /** m²K/W clothing (towel 0.08, robe 0.15). */
  insulation: number
  /** W/m² (seated 60, walk 110, chop 220, swim 220). */
  metabolic: number
  /** Extra W/m² (negative: bare feet in snow). */
  extra?: number
}

export type Traits = {
  /** Adaptation 0..1 (section A3). */
  heatA: number
  coldA: number
  /** Physiological impairment 0..1 (section A4). */
  alcohol: number
  /** K, physiological seconds per game second (default 5). */
  timeScale: number
  /** Difficulty multipliers. Heat speed already lives in timeScale. */
  heatSens: number
  coldSens: number
  /** Feature intensities (section A8.1). All default to 1 / on. */
  loylyBite?: number
  afterdrop?: number
  glow?: number
  sweatFatigue?: boolean
  wetChill?: boolean
}

export const Cc = 124000
export const Cs = 13800
/** Linear radiative coefficient, W/m²K. */
export const H_RAD = 4.7
/** Water heat-transfer coefficients, W/m²K. */
export const WATER_H = { still: 300, swim: 450, dive: 500, tub: 250 }

export const clamp01 = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))

/** Saturation vapour pressure, kPa (Magnus, like Sauna.humidity). */
export const psat = (T: number) => 0.6112 * Math.exp((17.62 * T) / (243.12 + T))
/** Vapour pressure, kPa, from absolute humidity in g/m³. */
export const pvFromRho = (rho: number, T: number) =>
  (rho * 0.4615 * (T + 273.15)) / 1000

export function newBody(): BodyState {
  return {
    core: 37.0,
    skin: 33.5,
    prevSkin: 33.5,
    sweatL: 0,
    wet: 0,
    heatDose: 0,
    coldDose: 0,
    glow: 0,
    strain: 0,
    shock: 0,
    burst: 0,
    cond: 0,
    esw: 0,
    shiv: 0,
    dTs: 0,
    qEnv: 0,
    warmth: 0.489,
  }
}

export const defaultTraits = (): Traits => ({
  heatA: 0,
  coldA: 0,
  alcohol: 0,
  timeScale: 5,
  heatSens: 1,
  coldSens: 1,
})

/** Core temperature at which a round is "Ready to cool". */
export function heatLimit(t: Pick<Traits, 'heatA' | 'alcohol'>) {
  return 38.2 + 0.35 * t.heatA - 0.3 * t.alcohol
}

/** Perceived warmth 0..1. The core dominates; the skin is bounded by tanh. */
export function warmth(b: BodyState, t: Pick<Traits, 'alcohol' | 'glow'>) {
  return clamp01(
    0.5 +
      (0.36 * (b.core - 37)) / 1.2 +
      0.16 * Math.tanh((b.skin - 34) / 7) +
      0.12 * b.glow * (t.glow ?? 1) +
      0.08 * t.alcohol,
  )
}

/** Perceived warmth for a hypothetical core/skin pair (HUD tick placement). */
export function warmthAt(core: number, skin: number, alcohol = 0) {
  return clamp01(
    0.5 + (0.36 * (core - 37)) / 1.2 + 0.16 * Math.tanh((skin - 34) / 7) + 0.08 * alcohol,
  )
}

/** Cold-shock response when the body enters water at `waterTemp`. */
export function enterWater(
  b: BodyState,
  waterTemp: number,
  t: Pick<Traits, 'coldA' | 'alcohol'>,
  scale = 1,
) {
  const s =
    clamp01((b.skin - waterTemp - 10) / 25) *
    (1 - 0.6 * t.coldA) *
    (1 + 0.3 * t.alcohol) *
    scale
  b.shock = clamp01(Math.max(b.shock, s))
  return b.shock
}

/** Hydration 0..1: sweat lost, drinks gained, alcohol diuresis lost. */
export function hydration(sweatL: number, drinks: number, diuresis: number) {
  return clamp01(1 - sweatL / 2.5 + 0.4 * drinks - 0.25 * diuresis)
}

function integrate(b: BodyState, e: Exposure, t: Traits, dt: number) {
  const alc = clamp01(t.alcohol)
  const coldS = Math.max(0, 33.7 - b.skin),
    warmC = Math.max(0, b.core - 36.8),
    coldC = Math.max(0, 36.8 - b.core)
  const skbf = clamp01(
    (6.3 + 15 * alc + 75 * warmC) /
      (1 + (0.5 + 0.3 * t.coldA) * coldS * (1 - 0.6 * alc)),
    0.5,
    90,
  )
  let kcs = 5.28 + 1.163 * skbf
  // Afterdrop intensity scales the core drain into a cold skin only.
  const ad = t.afterdrop ?? 1
  if (ad !== 1 && coldS > 0) kcs *= 1 + (ad - 1) * clamp01(coldS / 8)
  const shiv = Math.min(
    250,
    (19.4 * coldS * coldC + 6 * coldS) * (1 + 0.4 * t.coldA) * (1 - 0.5 * alc),
  )
  const M = e.metabolic + shiv
  let qEnv: number,
    E = 0,
    cond = 0,
    esw = 0
  if (e.kind === 'water') {
    qEnv = e.hc * (e.temp - b.skin)
    b.wet = 1
  } else {
    const Rcl = Math.max(0, e.insulation)
    const h = e.hc + H_RAD
    const Top = (e.hc * e.temp + H_RAD * e.radiant) / h
    qEnv = (Top - b.skin) / (Rcl + 1 / h)
    const he = (16.5 * e.hc) / (1 + 16.5 * e.hc * Rcl * 0.9)
    const Pa = pvFromRho(Math.max(0, e.vapour), e.temp),
      Psk = psat(b.skin)
    const Emax = he * (Psk - Pa)
    if (Emax < 0)
      cond = Math.min(450, -Emax) * (t.loylyBite ?? 1) * (1 - 0.15 * t.heatA)
    const onset = 36.85 - 0.25 * t.heatA
    const fatigue = t.sweatFatigue === false ? 0 : clamp01(b.sweatL / 2.0)
    // 0.6 (prototype 0.55) so 2 L of sweat costs ≥ 20 % of a round.
    const swMax = 380 * (1 + 0.3 * t.heatA) * (1 - 0.6 * fatigue)
    esw = clamp01(170 * (b.core - onset) + 22 * (b.skin - 34), 0, swMax)
    const eff = 1 - 0.45 * (esw / 380) ** 2
    const film = t.wetChill === false ? 0 : b.wet
    E = Math.max(0, Math.min(Emax, esw * eff + film * Math.max(0, Emax)))
    if (Emax > 0) b.sweatL += (esw * 1.9 * dt) / 2.43e6
    b.wet = Math.max(0, b.wet - dt * (Math.max(0, Emax) / 25000 + 0.002))
  }
  qEnv += e.extra ?? 0
  b.skin += (dt * (qEnv - E + cond + kcs * (b.core - b.skin))) / Cs
  b.core += (dt * (0.92 * M - kcs * (b.core - b.skin))) / Cc
  b.heatDose += (dt * Math.max(0, b.core - 37.2)) / 60
  const dTs = ((b.skin - b.prevSkin) / dt) * 60
  b.prevSkin = b.skin
  b.coldDose =
    b.coldDose * Math.exp(-dt / 300) + (dt * Math.max(0, 22 - b.skin)) / 900
  const glowT =
    dTs > 0.05 && b.core > 36.8 ? clamp01(b.coldDose) * clamp01(dTs / 0.8) : 0
  b.glow += (glowT - b.glow) * (1 - Math.exp(-dt / (glowT > b.glow ? 15 : 90)))
  b.strain = clamp01(
    b.strain +
      dt *
        ((Math.max(0, 14 - b.skin) / 14) *
          0.0016 *
          (1 - 0.35 * t.coldA) *
          t.coldSens -
          (b.skin > 24 ? 0.004 : 0)),
  )
  b.cond = cond
  b.esw = esw
  b.shiv = shiv
  b.qEnv = qEnv
  b.dTs = dTs
}

/**
 * Advance the body by `dtGame` game seconds. Explicit Euler, sub-stepped so a
 * single physiological step never exceeds 0.5 s (stable: Cs/h_water ≈ 28 s).
 */
export function stepBody(b: BodyState, e: Exposure, t: Traits, dtGame: number) {
  if (!(dtGame > 0)) return
  const total = dtGame * Math.max(0.01, t.timeScale)
  const n = Math.max(1, Math.ceil(total / 0.5))
  const dt = total / n
  for (let i = 0; i < n; i++) integrate(b, e, t, dt)
  // Game-clock decays: the felt löyly wave and the cold-shock gasp.
  b.burst *= Math.exp(-dtGame / 3)
  b.shock *= Math.exp(-dtGame / 8)
  if (!Number.isFinite(b.core) || !Number.isFinite(b.skin)) {
    // Never let a bad input poison the session.
    b.core = 37
    b.skin = b.prevSkin = 33.5
  }
  b.warmth = warmth(b, t)
}
