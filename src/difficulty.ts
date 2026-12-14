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
  sicknessMode: 1,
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
  Object.assign(c, presets[p])
  c.difficulty = p
  c.realistic = legacyRealistic(c)
  return { needsNewSession: sessionKeys.some((k, i) => c[k] !== before[i]) }
}

export function rules(c: Config) {
  return {
    /** The rack depletes; endless wood otherwise. */
    finiteWood: c.woodSupply > 0,
    /** Rack starts stocked; refill from the outdoor woodpile. */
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
