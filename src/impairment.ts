// One impairment value drives vision, control and physiology (IDEAS.md A4).
// Pure: the Babylon post-process and the CSS fallback live in postfx.ts.

const clamp = (n: number, a = 0, b = 1) => Math.min(b, Math.max(a, n))
const smooth = (x: number) => {
  const a = clamp(x)
  return a * a * (3 - 2 * a)
}

/** Impairment 0..~1.5 from blood alcohol, severity and cold-shock clarity. */
export function impairmentOf(alcohol: number, severity: number, clarity: number) {
  return smooth((alcohol - 0.1) / 0.8) * Math.max(0, severity) * (1 - 0.6 * clamp(clarity))
}

export type ScreenChannels = {
  /** px-equivalent, 0..2.5 */
  blur: number
  /** uv offset, 0..0.006 */
  doubleVision: number
  /** directional smear blend while turning, 0..0.35 */
  ghost: number
  /** uv offset, 0..0.003 */
  chroma: number
  /** 0..0.6 */
  vignette: number
  /** rgb 0..1 + amount 0..1 (heat red, cold blue, drunk amber) */
  tint: [number, number, number, number]
  saturation: number
  brightness: number
  thermal: {
    frost: number
    gasp: number
    heat: number
    glow: number
    time: number
    motion: number
    impact: number
    droplets: number
  }
}

export const soberChannels = (): ScreenChannels => ({
  blur: 0,
  doubleVision: 0,
  ghost: 0,
  chroma: 0,
  vignette: 0,
  tint: [0, 0, 0, 0],
  saturation: 1,
  brightness: 1,
  thermal: { frost: 0, gasp: 0, heat: 0, glow: 0, time: 0, motion: 0, impact: 0, droplets: 0 },
})

export type ChannelInput = {
  /** Impairment, already scaled by drunkSeverity. */
  impair: number
  /** Game time, seconds. */
  t: number
  /** 0..1 how far the core is past "Overheating" (0 when overheatFx is off). */
  heatOver: number
  /** Skin temperature, °C (cold tint). */
  skin: number
  /** 0..1 cold-shock tunnel. */
  shock: number
  /** 0..1 felt löyly wave flash. */
  flash: number
  wet?: number
  glow?: number
  /** Seconds since the plunge, for the single outward refraction wave. */
  impactAge?: number
}

export type Comfort = {
  drunkVision: number
  fxBlur: number
  fxDoubleVision: number
  fxTint: number
  motion?: boolean
  fxShake?: number
}

const hex = (h: number): [number, number, number] => [
  ((h >> 16) & 255) / 255,
  ((h >> 8) & 255) / 255,
  (h & 255) / 255,
]
const HEAT = hex(0xa8300a),
  COLD = hex(0x3a6ea8),
  DRUNK = hex(0x6b3a12),
  LOYLY = hex(0x6b2a0a)

/** Screen channels. Every value is finite and inside its documented range. */
export function impairmentChannels(i: ChannelInput, k: Comfort): ScreenChannels {
  const vis = clamp(i.impair * clamp(k.drunkVision, 0, 1.5), 0, 1.5)
  const imp = clamp(vis)
  const heat = clamp(i.heatOver)
  const tint = clamp(k.fxTint)
  const shock = clamp(i.shock)
  const cold = smooth((25 - i.skin) / 18)
  const impact = clamp(1 - (i.impactAge ?? 2) / 1.65)
  const wet = clamp(i.wet ?? 0)
  const frost = clamp(cold * (0.72 + 0.28 * wet) + (0.64 + impact) * shock)
  const glow = clamp(i.glow ?? 0) * (1 - frost)
  const t = Number.isFinite(i.t) ? i.t : 0
  const blur = clamp(
    Math.max(0.6 * imp * imp * (1 + 0.3 * Math.sin(1.35 * t)) * 1.6, heat * 1.2),
    0,
    2.5,
  )
  const doubleVision =
    0.006 * smooth((imp - 0.45) / 0.4) * (0.6 + 0.4 * Math.sin(0.7 * t))
  // Tint: the strongest cause wins, the others blend in softly.
  const parts: [[number, number, number], number][] = [
    [HEAT, heat * 0.55],
    [COLD, Math.max(cold * 0.55, shock * 0.64)],
    [DRUNK, imp * 0.45],
    [LOYLY, clamp(i.flash) * 0.12],
  ]
  let amount = 0
  const rgb: [number, number, number] = [0, 0, 0]
  for (const [c, a] of parts) amount += a
  if (amount > 0)
    for (const [c, a] of parts)
      for (let j = 0; j < 3; j++) rgb[j] += (c[j] * a) / amount
  const tintAmt = clamp(Math.max(...parts.map((p) => p[1])) * clamp(k.fxTint))
  return {
    thermal: {
      frost: frost * tint,
      gasp: shock * tint,
      heat: Math.max(heat, clamp(i.flash) * 0.65) * tint,
      glow: glow * tint,
      time: t,
      motion: k.motion === false ? 0 : clamp(k.fxShake ?? 1),
      impact,
      droplets: wet * clamp(shock * 2.4 + cold * 0.35) * tint,
    },
    blur: blur * clamp(k.fxBlur),
    doubleVision: clamp(doubleVision, 0, 0.006) * clamp(k.fxDoubleVision),
    ghost: clamp(0.35 * imp * imp, 0, 0.35) * clamp(k.fxBlur),
    chroma: clamp(0.003 * imp, 0, 0.003) * clamp(k.fxDoubleVision),
    vignette:
      clamp(Math.max(0.26 * imp, shock * 0.31, heat * 0.4, clamp(i.flash) * 0.12), 0, 0.6) *
      clamp(k.fxTint),
    tint: [rgb[0], rgb[1], rgb[2], tintAmt],
    saturation: 1 + 0.22 * smooth(imp / 0.9) * clamp(k.fxTint) - 0.14 * shock * tint,
    brightness: 1 + 0.04 * smooth(imp / 0.9),
  }
}

/** True when any channel would visibly change the frame. */
export function channelsActive(ch: ScreenChannels) {
  return (
    ch.thermal.frost > 0.015 ||
    ch.thermal.droplets > 0.02 ||
    ch.thermal.glow > 0.025 ||
    ch.blur > 0.01 ||
    ch.doubleVision > 0.00005 ||
    ch.ghost > 0.01 ||
    ch.chroma > 0.00005 ||
    ch.vignette > 0.01 ||
    ch.tint[3] > 0.01 ||
    Math.abs(ch.saturation - 1) > 0.01
  )
}

/** Visual sway amount 0..1 (camera and hands), before comfort scaling. */
export const swayAmount = (impair: number) => smooth(impair / 0.9)

/** Two-octave drift noise for strafing, −1..1. */
export const driftNoise = (t: number) =>
  0.6 * Math.sin(1.45 * t + 0.7) + 0.4 * Math.sin(3.1 * t + 2.3)

/** Stumble rate per second of movement (Poisson λ). */
export const stumbleRate = (impair: number, sprint: boolean) =>
  0.08 * impair * impair * (sprint ? 2.2 : 1)

/** Slow aim noise, radians, for interaction rays. */
export function aimJitter(t: number, amount: number) {
  return {
    yaw: amount * (0.7 * Math.sin(0.83 * t + 1.1) + 0.3 * Math.sin(2.21 * t)),
    pitch: amount * (0.7 * Math.sin(0.61 * t + 0.4) + 0.3 * Math.sin(1.73 * t + 2)),
  }
}

/**
 * Look lag: mouse deltas accumulate into an error the camera chases with an
 * (under)damped spring. ω = 30 − 22·impair rad/s, ζ = 1 − 0.35·impair.
 */
export type LookSpring = { ex: number; ey: number; vx: number; vy: number }
export const newLookSpring = (): LookSpring => ({ ex: 0, ey: 0, vx: 0, vy: 0 })
export function stepLookSpring(sp: LookSpring, impair: number, dt: number) {
  const imp = clamp(impair)
  const w = 30 - 22 * imp,
    z = 1 - 0.35 * imp
  let dx = 0,
    dy = 0
  const n = Math.max(1, Math.ceil(dt / (1 / 120)))
  const h = dt / n
  for (let i = 0; i < n; i++) {
    sp.vx += (w * w * sp.ex - 2 * z * w * sp.vx) * h
    sp.vy += (w * w * sp.ey - 2 * z * w * sp.vy) * h
    const mx = sp.vx * h,
      my = sp.vy * h
    sp.ex -= mx
    sp.ey -= my
    dx += mx
    dy += my
  }
  if (
    Math.abs(sp.ex) < 1e-5 &&
    Math.abs(sp.ey) < 1e-5 &&
    Math.abs(sp.vx) < 1e-4 &&
    Math.abs(sp.vy) < 1e-4
  ) {
    dx += sp.ex
    dy += sp.ey
    sp.ex = sp.ey = sp.vx = sp.vy = 0
  }
  return { dx, dy }
}
