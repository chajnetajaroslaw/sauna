// CPU stain maps (pure, no Babylon). R = blood, G = vomit, B = pee indoors / wetness outdoors, A = height
// of the surface the stain sits on (indoors, so floor and bench stains stay apart).
// Yard map: the 24 x 24 m window used by trails.ts (x -12..12, z -16..8) at 384 px.
// Indoor map: the cabin footprint at 128 px.
export type StainKind = 'blood' | 'vomit' | 'pee'
export type StainWhere = 'yard' | 'indoor'

export const YARD = { size: 384, x0: -12, z0: -16, span: 24 }
export const INDOOR = { size: 128, x0: -3.4, z0: -4.2, spanX: 6.8, spanZ: 6.4 }
/** Stored height scale for the A channel (metres per 255). */
export const HEIGHT_SCALE = 1.275

const CH = { blood: 0, vomit: 1, pee: 2 } as const

type Map = {
  data: Uint8Array
  size: number
  toPx(x: number, z: number): [number, number]
  pxPerM: [number, number]
  dirty: [number, number, number, number] | null
}
function makeMap(where: StainWhere): Map {
  if (where === 'yard') {
    const { size, x0, z0, span } = YARD
    return {
      data: new Uint8Array(size * size * 4),
      size,
      toPx: (x, z) => [((x - x0) / span) * size, ((z - z0) / span) * size],
      pxPerM: [size / span, size / span],
      dirty: null,
    }
  }
  const { size, x0, z0, spanX, spanZ } = INDOOR
  return {
    data: new Uint8Array(size * size * 4),
    size,
    toPx: (x, z) => [((x - x0) / spanX) * size, ((z - z0) / spanZ) * size],
    pxPerM: [size / spanX, size / spanZ],
    dirty: null,
  }
}

export class StainField {
  yard = makeMap('yard')
  indoor = makeMap('indoor')
  // Keep exact byte totals as pixels change, without scanning 128² pixels per impact.
  private roomTotals = [0, 0, 0]
  get hasIndoorStains() {
    return this.roomTotals[0] + this.roomTotals[1] + this.roomTotals[2] > 0
  }
  private tick = 0
  map(where: StainWhere) {
    return where === 'yard' ? this.yard : this.indoor
  }
  private mark(m: Map, x0: number, y0: number, x1: number, y1: number) {
    if (!m.dirty) m.dirty = [x0, y0, x1, y1]
    else {
      m.dirty[0] = Math.min(m.dirty[0], x0)
      m.dirty[1] = Math.min(m.dirty[1], y0)
      m.dirty[2] = Math.max(m.dirty[2], x1)
      m.dirty[3] = Math.max(m.dirty[3], y1)
    }
  }
  /** Rectangle changed since the last call, or null. */
  takeDirty(where: StainWhere) {
    const m = this.map(where)
    const d = m.dirty
    m.dirty = null
    return d ? { x: d[0], y: d[1], w: d[2] - d[0] + 1, h: d[3] - d[1] + 1 } : null
  }
  /** Add a soft blob. `amount` 0..1 is the strength at the centre. `y` is the surface height (indoors). */
  paint(kind: StainKind, where: StainWhere, x: number, z: number, radius: number, amount: number, y = 0) {
    const m = this.map(where)
    const [cx, cz] = m.toPx(x, z)
    const rx = radius * m.pxPerM[0],
      rz = radius * m.pxPerM[1]
    const x0 = Math.max(0, Math.floor(cx - rx)),
      x1 = Math.min(m.size - 1, Math.ceil(cx + rx)),
      z0 = Math.max(0, Math.floor(cz - rz)),
      z1 = Math.min(m.size - 1, Math.ceil(cz + rz))
    const ch = CH[kind]
    const h = Math.min(255, Math.round((y / HEIGHT_SCALE) * 255))
    let changed = false
    for (let j = z0; j <= z1; j++)
      for (let i = x0; i <= x1; i++) {
        const d = ((i - cx) / rx) ** 2 + ((j - cz) / rz) ** 2
        if (d >= 1) continue
        const k = (j * m.size + i) * 4
        const v = Math.round(255 * amount * (1 - d) ** 1.4)
        const delta = v - m.data[k + ch]
        if (delta > 0) {
          m.data[k + ch] = v
          if (where === 'indoor') this.roomTotals[ch] += delta
          changed = true
        }
        if (where === 'yard') {
          const wet = Math.min(255, v + 40)
          if (wet > m.data[k + 2]) {
            m.data[k + 2] = wet
            changed = true
          }
        } else if (v && m.data[k + 3] !== h) {
          m.data[k + 3] = h
          changed = true
        }
      }
    if (changed) this.mark(m, x0, z0, x1, z1)
  }
  /** Amount within reach of the pad, even when the centre is already clean. */
  patch(where: StainWhere, x: number, z: number, radius: number, y: number) {
    if (where === 'indoor' && !this.hasIndoorStains) return 0
    const m = this.map(where)
    const [cx, cz] = m.toPx(x, z)
    const rx = radius * m.pxPerM[0], rz = radius * m.pxPerM[1]
    let sum = 0
    for (let j = Math.max(0, Math.ceil(cz - rz)); j <= Math.min(m.size - 1, cz + rz); j++)
      for (let i = Math.max(0, Math.ceil(cx - rx)); i <= Math.min(m.size - 1, cx + rx); i++) {
        if (((i - cx) / rx) ** 2 + ((j - cz) / rz) ** 2 > 1) continue
        const k = (j * m.size + i) * 4
        if (where === 'indoor' && Math.abs(m.data[k + 3] - y * 255 / HEIGHT_SCALE) > 22) continue
        sum += m.data[k] + m.data[k + 1] + (where === 'indoor' ? m.data[k + 2] : 0)
      }
    return sum / (255 * this.unit(where))
  }
  /** Remove stain in a soft brush. Returns the amount removed (in total() units). */
  scrub(where: StainWhere, x: number, z: number, radius: number, strength: number, y?: number) {
    const m = this.map(where)
    const [cx, cz] = m.toPx(x, z)
    const rx = radius * m.pxPerM[0],
      rz = radius * m.pxPerM[1]
    const x0 = Math.max(0, Math.floor(cx - rx)),
      x1 = Math.min(m.size - 1, Math.ceil(cx + rx)),
      z0 = Math.max(0, Math.floor(cz - rz)),
      z1 = Math.min(m.size - 1, Math.ceil(cz + rz))
    if (strength <= 0) return 0
    let removed = 0
    const wantH = y === undefined ? -1 : (y / HEIGHT_SCALE) * 255
    for (let j = z0; j <= z1; j++)
      for (let i = x0; i <= x1; i++) {
        const d = ((i - cx) / rx) ** 2 + ((j - cz) / rz) ** 2
        if (d >= 1) continue
        const k = (j * m.size + i) * 4
        if (where === 'indoor' && wantH >= 0 && Math.abs(m.data[k + 3] - wantH) > 22) continue
        const f = strength * (1 - 0.6 * d)
        for (let ch = 0; ch < (where === 'indoor' ? 3 : 2); ch++) {
          const v = m.data[k + ch]
          if (!v) continue
          const left = v - Math.round(f * (90 + v * 0.65))
          const nv = left <= 12 ? 0 : left
          removed += v - nv
          if (where === 'indoor') this.roomTotals[ch] -= v - nv
          m.data[k + ch] = nv
          if (nv < v && where === 'yard') m.data[k + 2] = 170
        }
      }
    if (removed) this.mark(m, x0, z0, x1, z1)
    return removed / (255 * this.unit(where))
  }
  /** Pixels in a full-strength 10 cm radius blob: the unit total() is measured in. */
  private unit(where: StainWhere) {
    const m = this.map(where)
    return Math.PI * m.pxPerM[0] * m.pxPerM[1] * 0.01 * 0.4
  }
  /** Stain amount in the map, in "full-strength 10 cm blobs". */
  total(where: StainWhere, kind: StainKind) {
    if (where === 'indoor') return this.roomTotals[CH[kind]] / (255 * this.unit(where))
    const m = this.map(where),
      ch = CH[kind]
    let sum = 0
    for (let i = 0; i < m.data.length; i += 4) sum += m.data[i + ch]
    return sum / (255 * this.unit(where))
  }
  /** Stain value (0..1) at a point, optionally matching a surface height. */
  at(where: StainWhere, x: number, z: number, y?: number) {
    const m = this.map(where)
    const [px, pz] = m.toPx(x, z)
    const i = Math.floor(px),
      j = Math.floor(pz)
    if (i < 0 || j < 0 || i >= m.size || j >= m.size) return 0
    const k = (j * m.size + i) * 4
    if (where === 'indoor' && y !== undefined && Math.abs(m.data[k + 3] - (y / HEIGHT_SCALE) * 255) > 22) return 0
    return Math.max(m.data[k], m.data[k + 1], where === 'indoor' ? m.data[k + 2] : 0) / 255
  }
  /**
   * Outdoor stains thin out by about 1 percent per 10 s. Indoors they stay,
   * unless chores are off (`cleanup: false`): then they fade on their own over ~90 s.
   */
  fade(dt: number, opts: { cleanup: boolean }) {
    // Scanning the maps is not free: batch the elapsed time into one-second steps.
    this.acc += dt
    if (this.acc < 1) return
    const step = this.acc
    this.acc = 0
    this.fadeMap(this.yard, 0.001 * step)
    if (opts.cleanup || !this.hasIndoorStains) return false
    return this.fadeMap(this.indoor, step / 90)
  }
  private acc = 0
  private fadeMap(m: Map, fraction: number) {
    fraction = Math.min(1, fraction)
    this.tick++
    let any = false
    for (let i = 0; i < m.data.length; i += 4) {
      if (!m.data[i] && !m.data[i + 1] && (m === this.yard || !m.data[i + 2])) {
        if (m.data[i + 2]) {
          m.data[i + 2] = Math.max(0, m.data[i + 2] - 42)
          any = true
        }
        continue
      }
      if (!fraction) continue
      for (let ch = 0; ch < (m === this.indoor ? 3 : 2); ch++) {
        const v = m.data[i + ch]
        if (!v) continue
        // stochastic rounding so tiny steps still add up
        const r = (Math.imul(i + 1, 0x9e3779b1) ^ Math.imul(this.tick, 0x85ebca6b)) >>> 0
        const n = Math.floor(v * fraction + r / 4294967296)
        if (n > 0) {
          m.data[i + ch] = v - n
          if (m === this.indoor) this.roomTotals[ch] -= n
          any = true
        }
      }
      if (m === this.yard && !m.data[i] && !m.data[i + 1]) m.data[i + 2] = 0
    }
    if (any) this.mark(m, 0, 0, m.size - 1, m.size - 1)
    return any
  }
  clear() {
    this.roomTotals.fill(0)
    for (const m of [this.yard, this.indoor]) {
      m.data.fill(0)
      this.mark(m, 0, 0, m.size - 1, m.size - 1)
    }
  }
  /**
   * Scan the stain map into coarse world-space hotspots for Radar / Sense mode.
   * Returns centroids sorted by strength, with dominant stain kind.
   */
  clusters(where: StainWhere, max = 8) {
    if (where === 'indoor' && !this.hasIndoorStains) return []
    const m = this.map(where)
    const block = where === 'indoor' ? 8 : 16
    const cells = Math.floor(m.size / block)
    const out: { x: number; y: number; z: number; kind: StainKind; strength: number }[] = []
    const x0 = where === 'yard' ? YARD.x0 : INDOOR.x0
    const z0 = where === 'yard' ? YARD.z0 : INDOOR.z0
    const spanX = where === 'yard' ? YARD.span : INDOOR.spanX
    const spanZ = where === 'yard' ? YARD.span : INDOOR.spanZ
    for (let bj = 0; bj < cells; bj++) {
      for (let bi = 0; bi < cells; bi++) {
        let sumV = 0,
          sumP = 0,
          sumB = 0,
          wx = 0,
          wz = 0,
          wy = 0,
          wt = 0
        for (let dj = 0; dj < block; dj += 2) {
          const j = bj * block + dj
          for (let di = 0; di < block; di += 2) {
            const i = bi * block + di
            const k = (j * m.size + i) * 4
            const b = m.data[k],
              v = m.data[k + 1]
            const p = where === 'indoor' ? m.data[k + 2] : 0
            const w = Math.max(b, v, p)
            if (w < 18) continue
            sumB += b
            sumV += v
            sumP += p
            wx += i * w
            wz += j * w
            wy += m.data[k + 3] * w
            wt += w
          }
        }
        if (wt < 60) continue
        const px = wx / wt,
          pz = wz / wt
        out.push({
          x: x0 + (px / m.size) * spanX,
          y: where === 'indoor' ? (wy / wt / 255) * HEIGHT_SCALE : 0.05,
          z: z0 + (pz / m.size) * spanZ,
          kind: sumP > Math.max(sumV, sumB) ? 'pee' : sumV >= sumB ? 'vomit' : 'blood',
          strength: Math.min(1, wt / (255 * 14)),
        })
      }
    }
    out.sort((a, b) => b.strength - a.strength)
    return out.slice(0, max)
  }
}
