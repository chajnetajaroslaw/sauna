// Pure raster logic for the window glass (no Babylon, importable from Node).
//
// Pane coordinates: x spans (-width/2 + 0.19 .. width/2 - 1.6), y spans
// (0.928 .. 2.385). Channels of the RGBA field:
//   R: wiped clear     G: breath fog     B: wet rim / residual wetness (new)
export type Pt = { x: number; y: number }
export type Brush = {
  /** Metres in pane space. */
  radius: number
  /** Fraction of the radius that is a soft edge (0 = hard disc). */
  feather: number
  /** Residual wetness left behind, 0..1. */
  wet: number
  /** How much a fast swipe smears instead of clearing, 0..1. */
  speedFade: number
}
export const BRUSH = {
  finger: { radius: 0.032, feather: 0.5, wet: 0.2, speedFade: 0.15 },
  palm: { radius: 0.085, feather: 0.35, wet: 0.5, speedFade: 0.35 },
  towel: { radius: 0.19, feather: 0.25, wet: 0.8, speedFade: 0.2 },
  /** The E key wipe gesture (kept from the original tuning). */
  gesture: { radius: 0.139, feather: 0.35, wet: 0.5, speedFade: 0 },
  gestureTowel: { radius: 0.231, feather: 0.25, wet: 0.8, speedFade: 0 },
} as const satisfies Record<string, Brush>

export const FIELD_W = 512
export const FIELD_H = 256
export const PANE_H = 1.457
export const PANE_Y0 = 0.928
export const MAX_STAMPS_PER_CALL = 24
/** Seconds between regrowth ticks. */
export const TICK = 0.15

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
/** 1 inside the solid core, easing to 0 at the rim. `r` is the normalised radius 0..1. */
export function featherProfile(r: number, feather: number) {
  if (feather <= 0) return r < 1 ? 1 : 0
  return smoothstep(1, 1 - feather, r)
}
/** Half-life (seconds) of a cleared patch: dry room 140 s, thick steam 16 s. */
export function clearHalfLife(condensation: number, regrow = 1) {
  const c = Math.min(1, Math.max(0, condensation))
  return (140 + (16 - 140) * c) * [1.6, 1, 0.5][regrow]
}
export function maxCurvature(points: Pt[]) {
  // Turning angle between consecutive segments, radians.
  let worst = 0
  for (let i = 2; i < points.length; i++) {
    const ax = points[i - 1].x - points[i - 2].x,
      ay = points[i - 1].y - points[i - 2].y,
      bx = points[i].x - points[i - 1].x,
      by = points[i].y - points[i - 1].y
    const la = Math.hypot(ax, ay),
      lb = Math.hypot(bx, by)
    if (la < 1e-9 || lb < 1e-9) continue
    const cos = (ax * bx + ay * by) / (la * lb)
    worst = Math.max(worst, Math.acos(Math.min(1, Math.max(-1, cos))))
  }
  return worst
}

export function createGlassField(getWidth: () => number) {
  const w = FIELD_W,
    h = FIELD_H,
    data = new Uint8Array(w * h * 4)
  let prev: Pt | undefined, // last input point
    cur: Pt | undefined, // end of the curve stamped so far
    marked = false,
    fogged = false,
    acc = 0,
    tickNo = 0,
    lastStamps = 0
  let dMinX = w,
    dMinY = h,
    dMaxX = -1,
    dMaxY = -1
  const span = () => getWidth() - 1.79
  const markRect = (x0: number, y0: number, x1: number, y1: number) => {
    if (x0 < dMinX) dMinX = Math.max(0, x0)
    if (y0 < dMinY) dMinY = Math.max(0, y0)
    if (x1 > dMaxX) dMaxX = Math.min(w - 1, x1)
    if (y1 > dMaxY) dMaxY = Math.min(h - 1, y1)
  }
  const toPx = (p: Pt) => ({
    x: ((p.x + getWidth() / 2 - 0.19) * w) / span(),
    y: ((p.y - PANE_Y0) * h) / PANE_H,
  })
  /** Hash in 0..1, deterministic per (pixel, tick). */
  const rnd = (i: number, t: number) => {
    let x = Math.imul(i + 1, 0x9e3779b1) ^ Math.imul(t + 7, 0x85ebca6b)
    x = Math.imul(x ^ (x >>> 15), 0x2c1b3c6d)
    x ^= x >>> 12
    return (x >>> 0) / 4294967296
  }
  function stamp(p: Pt, brush: Brush, k: number) {
    const s = span()
    const rx = (brush.radius * w) / s,
      ry = (brush.radius * h) / PANE_H
    const { x: cx, y: cy } = toPx(p)
    // Reach slightly past the rim so the wet ring can sit on it.
    const ex = rx * 1.1,
      ey = ry * 1.1
    const x0 = Math.max(0, Math.floor(cx - ex)),
      x1 = Math.min(w, Math.ceil(cx + ex)),
      y0 = Math.max(0, Math.floor(cy - ey)),
      y1 = Math.min(h, Math.ceil(cy + ey))
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++) {
        const r = Math.sqrt(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2)
        if (r > 1.1) continue
        const idx = (y * w + x) * 4
        if (r < 1) {
          const prof = featherProfile(r, brush.feather)
          const v = 255 * prof
          if (v > 0) {
            data[idx] = Math.max(data[idx], Math.round(v * k))
            data[idx + 1] = Math.max(0, data[idx + 1] - Math.round(v * 1.1))
          }
          const inner = 0.4 * prof
          const ring = Math.max(0, 1 - Math.abs(r - 0.97) / 0.13)
          data[idx + 2] = Math.max(
            data[idx + 2],
            Math.round(255 * brush.wet * Math.max(inner, ring)),
          )
        } else {
          const ring = Math.max(0, 1 - Math.abs(r - 0.97) / 0.13)
          data[idx + 2] = Math.max(
            data[idx + 2],
            Math.round(255 * brush.wet * ring),
          )
        }
      }
    markRect(x0, y0, x1 - 1, y1 - 1)
    marked = true
  }
  /** Stamp along a segment (or quadratic Bezier) and report how many stamps it took. */
  function trace(a: Pt, c: Pt, d: Pt, brush: Brush, k: number) {
    const len = Math.hypot(c.x - a.x, c.y - a.y) + Math.hypot(d.x - c.x, d.y - c.y)
    let n = Math.max(1, Math.ceil(len / (brush.radius * 0.3)))
    // Widen the spacing instead of dropping the tail of a huge jump.
    if (n > MAX_STAMPS_PER_CALL) n = MAX_STAMPS_PER_CALL
    for (let i = 1; i <= n; i++) {
      const t = i / n,
        u = 1 - t
      stamp(
        {
          x: u * u * a.x + 2 * u * t * c.x + t * t * d.x,
          y: u * u * a.y + 2 * u * t * c.y + t * t * d.y,
        },
        brush,
        k,
      )
    }
    lastStamps = n
  }
  const mid = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
  /** Drag the brush to `p`. `dt` (seconds since the previous call) enables the speed smear. */
  function stroke(p: Pt, brush: Brush, dt = 0) {
    lastStamps = 0
    if (!prev || !cur) {
      stamp(p, brush, 1)
      prev = { x: p.x, y: p.y }
      cur = { x: p.x, y: p.y }
      lastStamps = 1
      return
    }
    const speed = dt > 1e-4 ? Math.hypot(p.x - prev.x, p.y - prev.y) / dt : 0
    const k = Math.min(1, Math.max(0.45, 1 - (brush.speedFade * speed) / 1.5))
    const end = mid(prev, p)
    trace(cur, prev, end, brush, k)
    cur = end
    prev = { x: p.x, y: p.y }
  }
  /** Finish the curve to the last input point and forget the stroke. */
  function end(brush?: Brush) {
    if (prev && cur && brush && (cur.x !== prev.x || cur.y !== prev.y))
      trace(cur, mid(cur, prev), prev, brush, 1)
    prev = cur = undefined
  }
  /** Reverse of wiping: exhaling on the glass paints soft condensation fog. */
  function fog(p: Pt, radius: number, strength = 1) {
    const s = span()
    const rx = (radius * w) / s,
      ry = (radius * h) / PANE_H
    const { x: cx, y: cy } = toPx(p)
    const y0 = Math.max(0, Math.floor(cy - ry)),
      y1 = Math.min(h, cy + ry),
      x0 = Math.max(0, Math.floor(cx - rx)),
      x1 = Math.min(w, cx + rx)
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++) {
        const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2
        if (d < 1) {
          const falloff = (1 - d) * (1 - d)
          const idx = (y * w + x) * 4
          const add = Math.round(falloff * 135 * strength)
          data[idx] = Math.max(0, data[idx] - Math.round(add * 1.6))
          data[idx + 1] = Math.min(255, data[idx + 1] + add)
        }
      }
    markRect(x0, y0, x1, y1)
    fogged = true
  }
  /** Advance regrowth. Returns true when pixels changed. */
  function update(dt: number, condensation: number, regrow = 1) {
    acc += dt
    if (!(marked || fogged) || acc < TICK) return false
    const step = acc
    acc = 0
    tickNo++
    const hl = clearHalfLife(condensation, regrow)
    const kR = 1 - Math.exp((-Math.LN2 * step) / hl)
    const kB = 1 - Math.exp((-Math.LN2 * step) / (hl * 2.5))
    // Fog dissolves faster in a drier room.
    const fogRate = (condensation > 0.2 ? 3.4 : 6.7) * step
    const s = span()
    marked = fogged = false
    let x0 = w,
      y0 = h,
      x1 = -1,
      y1 = -1
    for (let y = 0; y < h; y++) {
      // Beads come back along the frame first, as on real glass.
      const py = PANE_Y0 + (y / h) * PANE_H
      const edgeY = Math.min(py - PANE_Y0, PANE_Y0 + PANE_H - py)
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4
        const r = data[i],
          g = data[i + 1],
          b = data[i + 2]
        if (!(r | g | b)) continue
        const edge = Math.min(edgeY, (Math.min(x, w - 1 - x) / w) * s)
        const edgeBoost = 1 + 1.4 * (1 - smoothstep(0, 0.21, edge))
        const n = rnd(i, tickNo)
        if (r) {
          data[i] = Math.max(0, r - Math.floor(r * kR * edgeBoost + n))
          if (data[i]) marked = true
        }
        if (g) {
          data[i + 1] = Math.max(0, g - Math.floor(fogRate + n))
          if (data[i + 1]) fogged = true
        }
        if (b) {
          data[i + 2] = Math.max(0, b - Math.floor(b * kB * edgeBoost + n))
          if (data[i + 2]) marked = true
        }
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
    }
    if (x1 >= 0) markRect(x0, y0, x1, y1)
    return x1 >= 0
  }
  /** Rectangle changed since the last call, or null. */
  function takeDirty() {
    if (dMaxX < 0) return null
    const r = { x: dMinX, y: dMinY, w: dMaxX - dMinX + 1, h: dMaxY - dMinY + 1 }
    dMinX = w
    dMinY = h
    dMaxX = dMaxY = -1
    return r
  }
  return {
    data,
    width: w,
    height: h,
    stroke,
    end,
    fog,
    update,
    takeDirty,
    hasFog: () => fogged,
    get lastStamps() {
      return lastStamps
    },
    pixel(p: Pt) {
      const { x, y } = toPx(p)
      const i = (Math.floor(y) * w + Math.floor(x)) * 4
      return [data[i], data[i + 1], data[i + 2]] as const
    },
    clear() {
      data.fill(0)
      prev = cur = undefined
      marked = fogged = false
      markRect(0, 0, w - 1, h - 1)
    },
  }
}
export type GlassField = ReturnType<typeof createGlassField>
