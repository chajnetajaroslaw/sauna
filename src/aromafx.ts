// Pure helpers behind the aroma particle effects (no Babylon, importable from Node).
// Effects (effects.ts) owns the billboard pool and calls these to decide what to emit.
import { ingredient, shares, total, type Mix, type RGB } from './infusions.ts'

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const smooth01 = (x: number) => {
  const a = clamp01(x)
  return a * a * (3 - 2 * a)
}

/** Particle type codes added by the aroma and sickness work (see effects.ts shader). */
export const FX = {
  /** -12 - 0.1*slot (- 0.05 for the crisper sparkle style) */
  mote: -12,
  tar: -13,
  vomit: -16,
  ring: -17,
  /** -20 - slot */
  palette: -20,
} as const

export type AromaCaps = {
  /** Stateless twinkling motes visible at once. */
  motes: number
  /** Particles in one hiss burst. */
  hiss: number
  /** Tar wisps alive at once (shared with the smoke puff pool). */
  tar: number
  /** Ceiling stratification billboards. */
  ceiling: number
}
/** Quality gate (`aromaFx`: 0 off, 1 light, 2 full). */
export function aromaCaps(level: number): AromaCaps {
  return level >= 2
    ? { motes: 120, hiss: 26, tar: 60, ceiling: 24 }
    : level >= 1
      ? { motes: 40, hiss: 10, tar: 20, ceiling: 8 }
      : { motes: 0, hiss: 0, tar: 0, ceiling: 0 }
}

export const PALETTE_SIZE = 6
export type PaletteEntry = { id: string; share: number; color: RGB }
/**
 * Up to six ingredients by share, largest first. The pour in flight weighs
 * 60 percent, the air in the room 40 percent, so a plume shows what is being
 * boiled while old scents still tint the cabin.
 */
export function paletteMix(pour: Mix, air: Mix): PaletteEntry[] {
  const out = new Map<string, number>()
  const addShares = (m: Mix, weight: number) => {
    const sum = total(m)
    if (sum <= 1e-6) return
    for (const [id, n] of Object.entries(m)) out.set(id, (out.get(id) || 0) + (weight * n) / sum)
  }
  const pourSum = total(pour),
    airSum = total(air)
  addShares(pour, airSum > 0.02 ? 0.6 : 1)
  addShares(air, pourSum > 0.02 ? 0.4 : 1)
  return [...out.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, PALETTE_SIZE)
    .map(([id, share]) => ({ id, share, color: ingredient(id)?.steam ?? [1, 1, 1] }))
}
/** Weighted pick of a palette slot (0-based) from a random number in [0,1). */
export function pickSlot(palette: PaletteEntry[], r: number) {
  const sum = palette.reduce((a, p) => a + p.share, 0)
  if (sum <= 0) return -1
  let x = r * sum
  for (let i = 0; i < palette.length; i++) {
    x -= palette[i].share
    if (x <= 0) return i
  }
  return palette.length - 1
}

// --- stateless motes --------------------------------------------------------
const hash = (n: number) => {
  let x = Math.imul(Math.floor(n) | 0, 0x9e3779b1)
  x ^= x >>> 15
  x = Math.imul(x, 0x85ebca6b)
  x ^= x >>> 13
  return (x >>> 0) / 4294967296
}
export type Mote = { x: number; y: number; z: number; size: number; alpha: number }
/** Cycle length in seconds for one mote. */
export const MOTE_LIFE = 6.5
/**
 * Closed-form position of mote `i` at time `t` inside the cabin: random spot
 * per cycle, slow Brownian drift plus convective rise. Same inputs always
 * give the same output. Writes into `out` to avoid per-particle allocations.
 */
export function moteField(
  i: number,
  t: number,
  w: number,
  rear: number,
  out: Mote = { x: 0, y: 0, z: 0, size: 0, alpha: 0 },
): Mote {
  const phase = t / MOTE_LIFE + hash(i * 7 + 1)
  const cycle = Math.floor(phase),
    u = phase - cycle
  const seed = i * 131 + cycle * 17
  const x0 = (hash(seed + 1) * 2 - 1) * (w - 0.35)
  const z0 = rear + 0.3 + hash(seed + 2) * (2 - rear - 0.5)
  const y0 = 0.75 + hash(seed + 3) * 1.45
  const rise = 0.07 * u * MOTE_LIFE * (0.4 + 0.6 * hash(seed + 4))
  const a = hash(seed + 5) * 6.283
  out.x = Math.max(-w + 0.12, Math.min(w - 0.12, x0 + 0.1 * Math.sin(t * 0.7 + a) + 0.05 * Math.sin(t * 1.9 + a * 2)))
  out.z = Math.max(rear + 0.12, Math.min(1.95, z0 + 0.1 * Math.cos(t * 0.6 + a)))
  out.y = Math.min(2.5, y0 + rise)
  out.size = 0.004 + 0.005 * hash(seed + 6)
  out.alpha = Math.sin(Math.PI * u) * (0.5 + 0.5 * Math.sin(t * (3 + hash(seed + 7) * 3) + a * 9))
  return out
}
/** How many motes one ingredient gets: N_i = floor(MAX * smooth(conc/0.8) * fxRate). */
export function moteCount(conc: number, max: number, fxRate = 1) {
  return Math.floor(max * smooth01(conc / 0.8) * fxRate)
}
/** Which ingredients throw motes or sparkles, with their share of the mote budget. */
export function moteBudget(air: Mix, max: number) {
  const out: { id: string; n: number; sparkle: boolean }[] = []
  for (const [id, conc] of Object.entries(air)) {
    const ing = ingredient(id)
    if (!ing || (ing.fx !== 'mote' && ing.fx !== 'sparkle' && ing.fx !== 'ember')) continue
    const n = moteCount(conc, max, ing.fxRate)
    if (n > 0) out.push({ id, n, sparkle: ing.fx === 'sparkle' })
  }
  // Never exceed the cap in total.
  let sum = out.reduce((a, o) => a + o.n, 0)
  if (sum > max) {
    const k = max / sum
    for (const o of out) o.n = Math.floor(o.n * k)
    sum = out.reduce((a, o) => a + o.n, 0)
  }
  return out
}

// --- hiss burst plan --------------------------------------------------------
export type HissPlan = {
  power: number
  /** Fast vapour particles. */
  vapour: number
  droplets: number
  embers: number
  ring: boolean
}
/**
 * What a water hit on a hot stone throws up. `evaporated` is the mass of water
 * (ml) that hit; `temp` the stone temperature in C. Nothing under 100 C.
 */
export function hissPlan(
  evaporated: number,
  temp: number,
  level: number,
  air: Mix = {},
): HissPlan {
  const caps = aromaCaps(level)
  const power = clamp01((temp - 98) / 90) * Math.sqrt(Math.max(0, evaporated) / 200)
  if (caps.hiss <= 0 || temp <= 100 || evaporated <= 0)
    return { power: 0, vapour: 0, droplets: 0, embers: 0, ring: false }
  const p = Math.min(1, power)
  const vapour = Math.min(caps.hiss, Math.round(14 + 12 * p))
  const resin = (air.pine || 0) > 0.05 || (air.juniper || 0) > 0.05
  return {
    power,
    vapour,
    droplets: Math.round((6 + 4 * p) * (caps.hiss / 26 + 0.4)),
    embers: resin ? 2 + Math.round(2 * p) : 0,
    ring: p > 0.12,
  }
}
