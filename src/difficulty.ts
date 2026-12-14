// Difficulty as a bundle of granular config keys (IDEAS.md A5). Presets only
// WRITE keys; game code asks `rules(c)` and never reads the preset itself.
// Pure: type-only import from model.ts, so there is no runtime cycle.
import type { Config } from './model.ts'

export const difficultyNames = [
  'Relaxed',
  'Normal',
  'Realistic',
  'Hardcore',
  'Custom',
] as const

export const difficultyBlurbs = [
  'Endless wood and water. Body effects are gentle and never harmful.',
  'Logs burn away; restock from the woodpile. Cold and air can hurt.',
  'Split your own wood, gather water, eat. Heat and cold can kill.',
  'Everything on, faster body, harsher drink, slower progress.',
] as const

/** Keys a preset writes. Comfort sliders and hudBody are never touched. */
export const presetKeys = [
  'peaceful',
  'woodSupply',
  'waterSupply',
  'hunger',
  'requireMatches',
  'exposureRisk',
  'heatRisk',
  'fireRisk',
  'airRisk',
  'blackoutRisk',
  'fatalRisk',
  'drownRisk',
  'chopInjury',
  'chopDifficulty',
  'sicknessMode',
  'drunkSeverity',
  'plungeSobers',
  'bodyRate',
  'progressRate',
  'detraining',
  'hints',
  'loylyBite',
  'afterdrop',
  'coldShock',
  'coldRate',
] as const satisfies readonly (keyof Config)[]

export type DifficultyKeys = Pick<Config, (typeof presetKeys)[number]>

const relaxed: DifficultyKeys = {
  peaceful: false,
  woodSupply: 0,
  waterSupply: 0,
  hunger: false,
  requireMatches: false,
  exposureRisk: false,
  heatRisk: false,
  fireRisk: false,
  airRisk: false,
  blackoutRisk: false,
  fatalRisk: false,
  drownRisk: false,
  chopInjury: 0,
  chopDifficulty: 0,
  sicknessMode: 2,
  drunkSeverity: 0.7,
  plungeSobers: true,
  bodyRate: 0.8,
  progressRate: 1,
  detraining: false,
  hints: true,
  loylyBite: 0.8,
  afterdrop: 0.6,
  coldShock: 0.5,
  coldRate: 0.7,
}
const normal: DifficultyKeys = {
  ...relaxed,
  woodSupply: 1,
  exposureRisk: true,
  fireRisk: true,
  airRisk: true,
  chopInjury: 1,
  chopDifficulty: 1,
  drunkSeverity: 1,
  bodyRate: 1,
  loylyBite: 1,
  afterdrop: 1,
  coldShock: 1,
  coldRate: 1,
}
const realistic: DifficultyKeys = {
  ...normal,
  woodSupply: 2,
  waterSupply: 1,
  hunger: true,
  requireMatches: true,
  heatRisk: true,
  blackoutRisk: true,
  fatalRisk: true,
  sicknessMode: 2,
  plungeSobers: false,
  chopDifficulty: 2,
}
const hardcore: DifficultyKeys = {
  ...realistic,
  drownRisk: true,
  chopInjury: 2,
  drunkSeverity: 1.4,
  bodyRate: 1.25,
  progressRate: 0.5,
  detraining: true,
  hints: false,
}
export const presets = [relaxed, normal, realistic, hardcore] as const

export type ExperienceId = 'clean' | 'fun' | 'realistic' | 'sandbox'

export type ExperiencePreset = {
  id: ExperienceId
  name: string
  blurb: string
  patch: Partial<Config>
  rebuild?: boolean
}

/**
 * Curated experience profiles that also configure bodily/sandbox options
 * (peeing, puking, immunities, in-sauna gear) on top of difficulty hazards.
 */
export const experiences: Record<ExperienceId, ExperiencePreset> = {
  fun: {
    id: 'fun',
    name: 'Fun',
    blurb: 'Endless supplies, hot stove sparks, beer and bodily mishaps. No fatal hazards.',
    rebuild: true,
    patch: {
      ...relaxed,
      fireRisk: true,
      fireSpread: true,
      fireIntensity: 0,
      airRisk: true,
      manualVomit: true,
      vomitStomachLimit: false,
      peeEnabled: true,
      fartEnabled: true,
      immuneSmoke: false,
      immuneAir: false,
      saunaBeer: true,
      saunaCigarettes: false,
      saunaGrate: false,
      vomitCleanup: true,
      aromaHeatResponse: true,
    },
  },
  clean: {
    id: 'clean',
    name: 'Peaceful',
    blurb: 'Stay as long as you like. Endless fuel and water, no disasters or bodily mishaps.',
    rebuild: true,
    patch: {
      ...relaxed,
      peaceful: true,
      fireSpread: false,
      coldShock: 0,
      drunkSeverity: 0,
      aromaHeatResponse: false,
      sicknessMode: 0,
      manualVomit: false,
      peeEnabled: false,
      fartEnabled: false,
      immuneSmoke: true,
      immuneAir: true,
      saunaBeer: false,
      saunaCigarettes: false,
      saunaGrate: false,
      vomitCleanup: false,
    },
  },
  realistic: {
    id: 'realistic',
    name: 'Realistic',
    blurb: 'Start empty-handed: split wood, melt snow, light with matches, eat and survive real heat, cold & air.',
    rebuild: true,
    patch: {
      ...realistic,
      fireSpread: true,
      fireIntensity: 1,
      aromaHeatResponse: true,
      manualVomit: true,
      vomitStomachLimit: true,
      peeEnabled: true,
      fartEnabled: true,
      immuneSmoke: false,
      immuneAir: false,
      vomitCleanup: true,
      saunaBeer: false,
      saunaCigarettes: false,
      saunaGrate: false,
    },
  },
  sandbox: {
    id: 'sandbox',
    name: 'Mad Sandbox',
    blurb: 'Stocked finite wood rack (chop to restock), matches required + every hazard: fire, suffocation, death, peeing, puking, beer & smokes.',
    rebuild: true,
    patch: {
      ...relaxed,
      woodSupply: 3,
      requireMatches: true,
      exposureRisk: true,
      fireSpread: true,
      fireIntensity: 2,
      aromaHeatResponse: true,
      heatRisk: true,
      fireRisk: true,
      airRisk: true,
      blackoutRisk: true,
      fatalRisk: true,
      drownRisk: true,
      chopInjury: 2,
      chopDifficulty: 1,
      sicknessMode: 2,
      manualVomit: true,
      vomitStomachLimit: false,
      peeEnabled: true,
      fartEnabled: true,
      immuneSmoke: false,
      immuneAir: false,
      vomitCleanup: true,
      drunkSeverity: 1.4,
      saunaBeer: true,
      saunaCigarettes: true,
      saunaGrate: false,
    },
  },
}

export function matchExperience(c: Config): ExperienceId | null {
  for (const exp of Object.values(experiences)) {
    const entries = Object.entries(exp.patch) as [keyof Config, unknown][]
    if (entries.every(([k, v]) => c[k] === v)) return exp.id
  }
  return null
}

export function applyExperience(c: Config, id: ExperienceId) {
  const exp = experiences[id]
  const before = sessionKeys.map((k) => c[k])
  Object.assign(c, exp.patch)
  c.difficulty = matchPreset(c)
  c.realistic = legacyRealistic(c)
  return {
    needsNewSession: sessionKeys.some((k, i) => c[k] !== before[i]),
    rebuild: !!exp.rebuild,
    preset: exp,
  }
}

/** Keys whose change only makes sense with a fresh session. */
export const sessionKeys = ['woodSupply', 'waterSupply', 'hunger'] as const

/** The preset whose keys all match, or 4 (Custom). */
export function matchPreset(c: Config): 0 | 1 | 2 | 3 | 4 {
  for (let i = 0; i < presets.length; i++) {
    const p = presets[i]
    if (presetKeys.every((k) => c[k] === p[k])) return i as 0 | 1 | 2 | 3
  }
  return 4
}

/** The legacy `realistic` flag, derived for old readers only. */
export const legacyRealistic = (c: Pick<Config, 'woodSupply' | 'waterSupply'>) =>
  c.woodSupply === 2 && c.waterSupply === 1

export function applyPreset(c: Config, p: 0 | 1 | 2 | 3) {
  const before = sessionKeys.map((k) => c[k])
  if (c.peaceful) Object.assign(c, {
    fireSpread: true, manualVomit: true, peeEnabled: true, fartEnabled: true, immuneSmoke: false,
    immuneAir: false, vomitCleanup: true, aromaHeatResponse: true,
  })
  Object.assign(c, presets[p])
  c.difficulty = p
  c.realistic = legacyRealistic(c)
  return { needsNewSession: sessionKeys.some((k, i) => c[k] !== before[i]) }
}

export function rules(c: Config) {
  return {
    /** The rack depletes; endless wood otherwise. */
    finiteWood: c.woodSupply > 0,
    /** Rack starts stocked with 23 logs (either refillable from pile or must chop when empty). */
    prefilledRack: c.woodSupply === 1 || c.woodSupply === 3,
    /** Rack starts stocked; refill from the outdoor woodpile without chopping. */
    stockedRack: c.woodSupply === 1,
    /** Rack starts empty; only splitting refills it. */
    mustSplit: c.woodSupply === 2,
    gatherWater: c.waterSupply === 1,
    hunger: c.hunger,
    exposure: c.exposureRisk,
    timeScale: 5 * c.bodyRate,
    heatSens: 1,
    coldSens: c.coldRate,
  }
}
