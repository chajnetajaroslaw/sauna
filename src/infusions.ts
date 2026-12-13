// Things that can go into the bucket water.
//
// Every additive is plain data. The model mixes them by amount (drops for
// oils), the renderer blends their colours by share and the hands pick up the
// matching shelf item. To add a new kind (for example ice that chills the
// bucket and melts, or a herb bundle that steeps over time), add an entry with
// a new `kind`, then handle that kind in `Sauna.dose` (model.ts) and give it a
// shelf prop in `shelf` (room.ts). Everything else picks it up automatically.
export type RGB = [number, number, number]
export type Ingredient = {
  id: string
  name: string
  kind: 'oil' | 'roast'
  /** Glass and liquid colour, 0..1 */
  color: RGB
  /** Tint carried by the steam it perfumes */
  steam: RGB
  /** Scent strength per drop relative to the default */
  potency: number
}
const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as RGB
// The order matches the scent index used by the Aroma panel (0 is pure water).
export const ingredients: Ingredient[] = [
  { id: 'eucalyptus', name: 'Eucalyptus', kind: 'oil', color: hex('#2f9c86'), steam: hex('#bedfd9'), potency: 1.2 },
  { id: 'birch', name: 'Birch', kind: 'oil', color: hex('#a7bd3c'), steam: hex('#dfebae'), potency: 1 },
  { id: 'citrus', name: 'Citrus', kind: 'oil', color: hex('#ff8a1c'), steam: hex('#ffc57e'), potency: 0.9 },
  { id: 'lavender', name: 'Lavender', kind: 'oil', color: hex('#8a5ad8'), steam: hex('#dbc4ff'), potency: 1 },
  { id: 'pine', name: 'Pine', kind: 'oil', color: hex('#3f7f34'), steam: hex('#c6dfbd'), potency: 1.1 },
]
export const pureSteam = hex('#fff0dd')
// Air-only aromas never appear as bottles or bucket presets.
const roast: Ingredient[] = [
  { id: 'steak', name: 'Sizzling steak', kind: 'roast', color: hex('#dd7c38'), steam: hex('#ffc67f'), potency: 1 },
  { id: 'sausage', name: 'Smoked sausage', kind: 'roast', color: hex('#dc925c'), steam: hex('#ffc67f'), potency: 1 },
  { id: 'char', name: 'Burnt meat', kind: 'roast', color: hex('#77625a'), steam: hex('#b6a993'), potency: 1 },
  { id: 'smoke', name: 'Cigarette smoke', kind: 'roast', color: hex('#96a3b5'), steam: hex('#b5c0cf'), potency: 1.1 },
  { id: 'pee', name: 'Steamed pee', kind: 'roast', color: hex('#d4b828'), steam: hex('#e8d868'), potency: 1.35 },
  { id: 'beer', name: 'Steamed beer', kind: 'roast', color: hex('#d99626'), steam: hex('#f2cf7e'), potency: 1.25 },
]
export const ingredient = (id: string) => ingredients.find((i) => i.id === id) ?? roast.find(i=>i.id===id)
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
  if (list.length === 1) return list[0].name
  return list
    .slice(0, 3)
    .map((s) => s.name + (percent ? ' ' + Math.round(s.share * 100) + '%' : ''))
    .join(' + ')
}
export function dominant(m: Mix) {
  const top = shares(m)[0]
  return top ? scentIndex(top.id) : 0
}
