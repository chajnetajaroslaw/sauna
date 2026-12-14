// Things that can go into the bucket water.
//
// Every additive is plain data. The model mixes them by amount (drops for
// oils), the renderer blends their colours by share and the hands pick up the
// matching shelf item. To add a new kind (for example ice that chills the
// bucket and melts, or a herb bundle that steeps over time), add an entry with
// a new `kind`, then handle that kind in `Sauna.dose` (model.ts) and give it a
// shelf prop in `shelf` (room.ts). Everything else picks it up automatically.
export type RGB = [number, number, number]
/** -1 vile .. 0 neutral .. +1 lovely */
export type Valence = number
export type Family =
  | 'herbal'
  | 'floral'
  | 'fruity'
  | 'resinous'
  | 'smoky'
  | 'foul'
  | 'malty'
  | 'savoury'
export type FxStyle = 'mote' | 'sparkle' | 'wisp' | 'plume' | 'ember' | 'none'
export type Ingredient = {
  id: string
  name: string
  kind: 'oil' | 'roast' | 'ambient'
  /** Glass and liquid colour, 0..1 */
  color: RGB
  /** Tint carried by the steam it perfumes (the scatter tint, see fogParams) */
  steam: RGB
  /** Scent strength per drop relative to the default */
  potency: number
  /** 0..1 how much it colours fog at all (oils ~0.36, smoke 0.45, pee 1) */
  chroma: number
  /** True for particles (smoke, tar, char): they absorb light and brown the fog */
  aerosol: boolean
  family: Family
  valence: Valence
  /** 0..1 throat and eye irritation per unit concentration */
  irritant: number
  /** 0..1 nausea per unit concentration of its unpleasant part */
  nauseant: number
  /** Concentration at which it turns overpowering (valence swings negative) */
  pungency: number
  /** Multiplier on the air decay rate. 1 = the original rate. */
  decay: number
  /** 0..1 how much it stratifies to the ceiling (hot air) rather than lingering low */
  lift: number
  /** bloom: yield boost on hot stones. scorch: fraction pyrolysed to tar above OIL_SCORCH_TEMP (220 C). */
  heat: { bloom: number; scorch: number }
  fx: FxStyle
  /** Relative particle emit rate */
  fxRate: number
}
const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as RGB
type Base = Pick<Ingredient, 'id' | 'name' | 'color' | 'steam' | 'potency'>
const make = (
  base: Base,
  kind: Ingredient['kind'],
  rest: Omit<Ingredient, keyof Base | 'kind'>,
): Ingredient => ({ ...base, kind, ...rest })
const oil = (
  base: Base,
  family: Family,
  valence: number,
  irritant: number,
  pungency: number,
  decay: number,
  lift: number,
  bloom: number,
  scorch: number,
  fx: FxStyle,
) =>
  make(base, 'oil', {
    chroma: 0.36,
    aerosol: false,
    family,
    valence,
    irritant,
    nauseant: 0.3,
    pungency,
    decay,
    lift,
    heat: { bloom, scorch },
    fx,
    fxRate: 1,
  })
// The order matches the scent index used by the Aroma panel (0 is pure water).
export const ingredients: Ingredient[] = [
  oil({ id: 'eucalyptus', name: 'Eucalyptus', color: hex('#2f9c86'), steam: hex('#bedfd9'), potency: 1.2 }, 'herbal', 0.7, 0.35, 1.1, 0.8, 0.7, 0.3, 0.5, 'sparkle'),
  oil({ id: 'birch', name: 'Birch', color: hex('#a7bd3c'), steam: hex('#dfebae'), potency: 1 }, 'herbal', 0.6, 0.05, 2.0, 1.0, 0.5, 0.2, 0.2, 'mote'),
  oil({ id: 'citrus', name: 'Citrus', color: hex('#ff8a1c'), steam: hex('#ffc57e'), potency: 0.9 }, 'fruity', 0.8, 0.05, 1.8, 1.5, 0.8, 0.5, 0.6, 'sparkle'),
  oil({ id: 'lavender', name: 'Lavender', color: hex('#8a5ad8'), steam: hex('#dbc4ff'), potency: 1 }, 'floral', 0.7, 0, 1.7, 0.7, 0.4, 0.2, 0.3, 'wisp'),
  oil({ id: 'pine', name: 'Pine', color: hex('#3f7f34'), steam: hex('#c6dfbd'), potency: 1.1 }, 'resinous', 0.6, 0.1, 1.6, 0.9, 0.3, 0.3, 0.7, 'ember'),
  oil({ id: 'menthol', name: 'Menthol', color: hex('#63dcd9'), steam: hex('#cff6fa'), potency: 1.25 }, 'herbal', 0.5, 0.4, 0.9, 0.8, 0.9, 0.2, 0.8, 'sparkle'),
  oil({ id: 'juniper', name: 'Juniper', color: hex('#4864a3'), steam: hex('#c3cfea'), potency: 1 }, 'resinous', 0.5, 0.1, 1.8, 0.9, 0.5, 0.3, 0.5, 'mote'),
]
export const pureSteam = hex('#fff0dd')
const air = (
  base: Base,
  kind: 'roast' | 'ambient',
  o: {
    chroma: number
    aerosol?: boolean
    family: Family
    valence: number
    irritant: number
    nauseant: number
    pungency: number
    decay: number
    lift: number
    fx: FxStyle
  },
) =>
  make(base, kind, {
    chroma: o.chroma,
    aerosol: o.aerosol ?? false,
    family: o.family,
    valence: o.valence,
    irritant: o.irritant,
    nauseant: o.nauseant,
    pungency: o.pungency,
    decay: o.decay,
    lift: o.lift,
    heat: { bloom: 0, scorch: 0 },
    fx: o.fx,
    fxRate: 1,
  })
// Air-only aromas never appear as bottles or bucket presets.
const roast: Ingredient[] = [
  air({ id: 'steak', name: 'Sizzling steak', color: hex('#dd7c38'), steam: hex('#ffc67f'), potency: 1 }, 'roast', { chroma: 0.15, family: 'savoury', valence: 0.4, irritant: 0, nauseant: 0, pungency: 1.5, decay: 1.2, lift: 0.5, fx: 'wisp' }),
  air({ id: 'sausage', name: 'Smoked sausage', color: hex('#dc925c'), steam: hex('#ffc67f'), potency: 1 }, 'roast', { chroma: 0.15, family: 'savoury', valence: 0.4, irritant: 0, nauseant: 0, pungency: 1.5, decay: 1.2, lift: 0.5, fx: 'wisp' }),
  air({ id: 'char', name: 'Burnt meat', color: hex('#77625a'), steam: hex('#b6a993'), potency: 1 }, 'roast', { chroma: 0.4, aerosol: true, family: 'smoky', valence: -0.7, irritant: 0.9, nauseant: 0.6, pungency: 0.8, decay: 0.7, lift: 0.5, fx: 'wisp' }),
  air({ id: 'smoke', name: 'Cigarette smoke', color: hex('#96a3b5'), steam: hex('#b5c0cf'), potency: 1.1 }, 'roast', { chroma: 0.45, aerosol: true, family: 'smoky', valence: -0.5, irritant: 0.8, nauseant: 0.5, pungency: 0.9, decay: 0.8, lift: 0.6, fx: 'plume' }),
  air({ id: 'pee', name: 'Steamed pee', color: hex('#d4b828'), steam: hex('#e8d868'), potency: 1.35 }, 'roast', { chroma: 1, family: 'foul', valence: -0.9, irritant: 0.5, nauseant: 0.8, pungency: 0.6, decay: 0.6, lift: 0.4, fx: 'plume' }),
  air({ id: 'beer', name: 'Steamed beer', color: hex('#d99626'), steam: hex('#f2cf7e'), potency: 1.25 }, 'roast', { chroma: 0.3, family: 'malty', valence: -0.1, irritant: 0, nauseant: 0.1, pungency: 1.0, decay: 0.9, lift: 0.4, fx: 'plume' }),
]
/** Made by the model, never bought: scorched oil and sick. */
const ambient: Ingredient[] = [
  air({ id: 'tar', name: 'Scorched tar', color: hex('#4a3a2c'), steam: hex('#8b7a66'), potency: 1 }, 'ambient', { chroma: 0.4, aerosol: true, family: 'smoky', valence: -0.1, irritant: 0.6, nauseant: 0.4, pungency: 1.0, decay: 0.6, lift: 0.3, fx: 'wisp' }),
  air({ id: 'vomit', name: 'Sick', color: hex('#b4a35a'), steam: hex('#cdbd7c'), potency: 1 }, 'ambient', { chroma: 0.3, family: 'foul', valence: -1, irritant: 0.4, nauseant: 1, pungency: 0.4, decay: 0.45, lift: 0.2, fx: 'none' }),
  air({ id: 'fart', name: 'Fart cloud', color: hex('#6f9646'), steam: hex('#a7be7e'), potency: 1.3 }, 'ambient', { chroma: 0.58, family: 'foul', valence: -0.95, irritant: 0.62, nauseant: 0.92, pungency: 0.48, decay: 0.65, lift: 0.25, fx: 'plume' }),
]
export const ingredient = (id: string) =>
  ingredients.find((i) => i.id === id) ??
  roast.find((i) => i.id === id) ??
  ambient.find((i) => i.id === id)
/** Scent index (1-based, 0 = pure water) for an ingredient id. */
export const scentIndex = (id: string) => ingredients.findIndex((i) => i.id === id) + 1

/** Amounts by ingredient id. */
export type Mix = Record<string, number>
export const total = (m: Mix) => Object.values(m).reduce((a, b) => a + b, 0)
export function potency(m: Mix) {
  let p = 0
  for (const [id, n] of Object.entries(m)) p += n * (ingredient(id)?.potency ?? 1)
  return p
}
export function add(target: Mix, source: Mix, scale = 1) {
  for (const [id, n] of Object.entries(source))
    target[id] = (target[id] || 0) + n * scale
  return target
}
/** Remove a fraction of every ingredient and return what was removed. */
export function take(m: Mix, fraction: number): Mix {
  const out: Mix = {},
    f = Math.min(1, Math.max(0, fraction))
  for (const id of Object.keys(m)) {
    out[id] = m[id] * f
    m[id] -= out[id]
    if (m[id] < 1e-4) delete m[id]
  }
  return out
}
export function decay(m: Mix, factor: number) {
  for (const id of Object.keys(m)) {
    m[id] *= factor
    if (m[id] < 1e-4) delete m[id]
  }
}
/** Share-weighted colour of a mix, or `base` when it is empty. */
export function blend(m: Mix, pick: (i: Ingredient) => RGB, base: RGB): RGB {
  const sum = total(m)
  if (sum <= 1e-6) return base
  const out: RGB = [0, 0, 0]
  for (const [id, n] of Object.entries(m)) {
    const item = ingredient(id)
    if (!item) continue
    const c = pick(item)
    for (let k = 0; k < 3; k++) out[k] += (c[k] * n) / sum
  }
  return out
}
/** Ingredients by share, largest first. */
export function shares(m: Mix) {
  const sum = total(m)
  return Object.entries(m)
    .filter(([, n]) => n / sum > 0.04)
    .sort((a, b) => b[1] - a[1])
    .map(([id, n]) => ({ id, name: ingredient(id)?.name ?? id, share: n / sum }))
}
export function describe(m: Mix, percent = false) {
  const list = shares(m)
  if (!list.length) return ''
  const recipe = recipeOf(m)?.name
  if (list.length === 1) return list[0].name
  const shown = list
    .slice(0, 4)
    .map((s) => s.name + (percent ? ' ' + Math.round(s.share * 100) + '%' : ''))
    .join(' + ')
  const extra = list.length > 4 ? ` +${list.length - 4}` : ''
  return (recipe ? recipe + ': ' : '') + shown + extra
}
export function dominant(m: Mix) {
  const top = shares(m)[0]
  return top ? scentIndex(top.id) : 0
}

// ---------------------------------------------------------------------------
// Aroma simulation helpers (all pure)
// ---------------------------------------------------------------------------
const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const smooth01 = (x: number) => {
  const a = clamp01(x)
  return a * a * (3 - 2 * a)
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** Base fade rate of aromas in the room air (per second). */
export const airDecayRate = (vent: number, doorOpen: boolean) =>
  0.03 + vent * 0.07 + (doorOpen ? 0.24 : 0)

/** Fade every ingredient at its own pace (citrus quickly, lavender slowly). */
export function decayMix(
  m: Mix,
  dt: number,
  air: { vent: number; door: boolean },
  perIngredient = true,
) {
  const base = airDecayRate(air.vent, air.door)
  for (const id of Object.keys(m)) {
    const k = perIngredient ? (ingredient(id)?.decay ?? 1) : 1
    m[id] *= Math.exp(-dt * base * k)
    if (m[id] < 1e-4) delete m[id]
  }
}

/** Stone temperature (°C) above which direct water+oil pours begin scorching into tar. */
export const OIL_SCORCH_TEMP = 220

/**
 * Per-ingredient yield of one boiled pour. `gain` is the scalar the old model
 * added in proportion to each share. Hot stones bloom the oil cleanly up to
 * OIL_SCORCH_TEMP (220 °C); genuinely overheated stones scorch part of it into tar.
 * Mass never exceeds gain*(1+bloom).
 */
export function pourYield(
  pour: Mix,
  gain: number,
  stones: number,
  heatResponse = true,
) {
  const sum = total(pour)
  const out: Mix = {}
  let tar = 0
  if (sum <= 0 || gain <= 0) return { out, tar }
  for (const [id, n] of Object.entries(pour)) {
    const ing = ingredient(id)
    let g = (gain * n) / sum
    if (heatResponse && ing) {
      g *= 1 + ing.heat.bloom * clamp01((stones - 110) / 80)
      if (stones > OIL_SCORCH_TEMP) {
        const pyro = ing.heat.scorch * clamp01((stones - OIL_SCORCH_TEMP) / 65)
        tar += g * pyro * 0.6
        g *= 1 - pyro
      }
    }
    out[id] = g
  }
  return { out, tar }
}

/** Concentration of each ingredient as smelled at head height. */
export function exposureOf(m: Mix, headY: number): Mix {
  const out: Mix = {}
  const h = smooth01((headY - 0.9) / 1.2)
  for (const [id, n] of Object.entries(m)) {
    const lift = ingredient(id)?.lift ?? 0.5
    out[id] = n * lerp(1.35 - 0.7 * lift, 0.65 + 0.7 * lift, h)
  }
  return out
}

// Family synergy (+) and clash (-), symmetric.
const compat: Record<string, number> = {
  'herbal|resinous': 0.5,
  'fruity|herbal': 0.2,
  'floral|fruity': 0.4,
  'floral|herbal': 0.1,
  'resinous|smoky': 0.2,
  'fruity|smoky': -0.5,
  'floral|smoky': -0.6,
  'floral|foul': -0.8,
  'herbal|malty': -0.2,
}
export function familyCompat(a: Family, b: Family) {
  if (a === 'foul' || b === 'foul') return a === b ? 0 : -0.8
  return compat[[a, b].sort().join('|')] ?? 0
}

export type Recipe = {
  id: string
  name: string
  needs: Record<string, number>
  /** Fractional potency bonus. */
  buff: number
  /** A clash, not a blend: shown but never buffed. */
  clash?: boolean
}
export const mixRecipes: Recipe[] = [
  { id: 'menthol-storm', name: 'Menthol Storm', needs: { eucalyptus: 0.25, menthol: 0.25 }, buff: 0 },
  { id: 'taiga', name: 'Taiga', needs: { pine: 0.15, birch: 0.15, eucalyptus: 0.15 }, buff: 0.1 },
  { id: 'orchard', name: 'Orchard Dusk', needs: { citrus: 0.25, lavender: 0.25 }, buff: 0.05 },
  { id: 'burnt-orange', name: 'Burnt Orange', needs: { citrus: 0.25, smoke: 0.25 }, buff: 0, clash: true },
]
export function recipeOf(m: Mix): Recipe | undefined {
  const sum = total(m)
  if (sum <= 1e-6) return
  return mixRecipes.find((r) =>
    Object.entries(r.needs).every(([id, min]) => (m[id] || 0) / sum >= min),
  )
}

export type Profile = {
  /** -1 vile .. +1 lovely */
  valence: number
  irritation: number
  nausea: number
  chroma: number
  aerosol: number
  dominantFamily: Family | ''
  recipe?: string
}
/** How the air or a pour reads: pleasant or foul, harsh, tinted, smoky. */
export function profile(m: Mix): Profile {
  const sum = total(m)
  if (sum <= 1e-6)
    return { valence: 0, irritation: 0, nausea: 0, chroma: 0, aerosol: 0, dominantFamily: '' }
  let num = 0,
    irritation = 0,
    nausea = 0,
    chroma = 0,
    aerosol = 0
  const byFamily: Partial<Record<Family, number>> = {}
  const present: { ing: Ingredient; c: number }[] = []
  for (const [id, c] of Object.entries(m)) {
    const ing = ingredient(id)
    if (!ing || c <= 0) continue
    present.push({ ing, c })
    const over = Math.max(0, c / ing.pungency - 1)
    const val = Math.max(-1, ing.valence - 0.8 * over)
    // A bad smell dominates a good one.
    num += c * val * (val < 0 ? 1.6 : 1)
    irritation += c * ing.irritant + 0.25 * over * c
    nausea += c * Math.max(0, -val) * ing.nauseant + 0.6 * over * c
    chroma += c * ing.chroma
    aerosol += ing.aerosol ? c : 0
    byFamily[ing.family] = (byFamily[ing.family] || 0) + c
  }
  for (let i = 0; i < present.length; i++)
    for (let j = i + 1; j < present.length; j++)
      num +=
        familyCompat(present[i].ing.family, present[j].ing.family) *
        Math.sqrt(present[i].c * present[j].c)
  const top = Object.entries(byFamily).sort((a, b) => b[1] - a[1])[0]
  return {
    valence: Math.max(-1, Math.min(1, num / sum)),
    irritation,
    nausea,
    chroma: chroma / sum,
    aerosol,
    dominantFamily: (top?.[0] as Family) ?? '',
    recipe: recipeOf(m)?.name,
  }
}

const WHITE: RGB = [1, 1, 1]
export type FogParams = {
  tint: RGB
  tintAmt: number
  absorb: RGB
  absorbAmt: number
}
/**
 * Physically plausible fog colour. Droplets scatter near-neutral and oils are
 * colourless vapour, so oils only hint at a tint (chroma-limited). Aerosols
 * (smoke, tar, char) absorb light and brown the fog.
 */
export function fogParams(aromas: Mix, scent = total(aromas)): FogParams {
  const sum = total(aromas)
  if (sum <= 1e-6)
    return { tint: [...WHITE], tintAmt: 0, absorb: [...WHITE], absorbAmt: 0 }
  const tint: RGB = [0, 0, 0],
    absorb: RGB = [0, 0, 0]
  let chroma = 0,
    aerosol = 0
  for (const [id, n] of Object.entries(aromas)) {
    const ing = ingredient(id)
    if (!ing) continue
    // Colour is weighted by how much each ingredient actually tints.
    // Between the pale steam tint and the liquid colour: visible in thin haze, never neon.
    for (let k = 0; k < 3; k++) tint[k] += n * ing.chroma * lerp(ing.steam[k], ing.color[k], 0.5)
    chroma += n * ing.chroma
    if (ing.aerosol) {
      aerosol += n
      for (let k = 0; k < 3; k++) absorb[k] += n * (lerp(ing.steam[k], [0.6, 0.5, 0.4][k], 0.35) * 0.9)
    }
  }
  if (chroma > 1e-6) for (let k = 0; k < 3; k++) tint[k] /= chroma
  else tint.fill(1)
  if (aerosol > 1e-6) for (let k = 0; k < 3; k++) absorb[k] /= aerosol
  else absorb.fill(1)
  return {
    tint,
    // A mere trace of scent does not tint the room.
    tintAmt: (1 - Math.exp(-1.4 * chroma)) * smooth01(scent / 0.08),
    absorb,
    absorbAmt: 1 - Math.exp(-aerosol * 1.1),
  }
}
