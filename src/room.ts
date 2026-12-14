import { yard } from './levels'
import { equipment } from './gear'
import { buildSpeaker } from './speaker'
import { lakeside } from './outside'
import { Batch, V, Surface as S, pi } from './geometry'
import { dimensions, type Config } from './model'
import { ingredients } from './infusions'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import type { Material } from '@babylonjs/core/Materials/material'
export type Bottle = { id: string; mesh: Mesh; tip: TransformNode; home: V }
/** Wall vent centre, used by the hands and the steam drift. */
export function ventSpot(c: Config) {
  const { w, bz } = dimensions(c)
  return new V(w - 0.05, 2.1, bz)
}
/** Shelf on top of the log rack: one dropper bottle per ingredient. */
export function shelfSpot(c: Config) {
  const { w, rear } = dimensions(c)
  return { x: w - 0.29, y: 0.892, z: rear + 0.556 }
}
function bottles(c: Config, m: Material, g: Batch): Bottle[] {
  const { x, y, z } = shelfSpot(c)
  // Keep the dropper bottles within the tray, leaving the front
  // half of the log rack top clear for matches and an optional cigarette pack.
  g.box(x, y - 0.01, z, 0.13, 0.02, 0.68, S.Wood, 1.1, 0.004)
  g.box(x - 0.057, y + 0.012, z, 0.016, 0.045, 0.68, S.Wood, 1.2, 0.004)
  for (const sign of [-1, 1])
    g.box(
      x,
      y + 0.012,
      z + sign * 0.332,
      0.13,
      0.045,
      0.016,
      S.Wood,
      1.2,
      0.004,
    )
  const n = ingredients.length
  return ingredients.map((item, i) => {
    const b = new Batch(),
      start = b.vertices
    b.cyl(0, -0.012, 0, 0.03, 0.106, S.Tint, 1, 0.03, true, 28)
    b.rod(
      new V(0, 0.041, 0),
      new V(0, 0.066, 0),
      0.03,
      S.Tint,
      1,
      0.012,
      28,
      false,
    )
    b.cyl(0, 0.077, 0, 0.0115, 0.024, S.Tint, 1, 0.0115, false, 16)
    b.paint(start, item.color)
    b.cyl(0, -0.018, 0, 0.0306, 0.046, S.Fabric, 0.86, 0.0306, false, 28)
    b.cyl(0, 0.096, 0, 0.0142, 0.02, S.Black, 1, 0.013, true, 16)
    b.cyl(0, 0.111, 0, 0.004, 0.012, S.Black, 1, 0.002, true, 8)
    const mesh = b.build('oil ' + item.id, m)
    const home = new V(x, y + 0.065, z + (i - (n - 1) / 2) * (0.54 / (n - 1)))
    mesh.position.copyFrom(home)
    const tip = new TransformNode('dropper ' + item.id, m.getScene())
    tip.parent = mesh
    tip.position.set(0, 0.118, 0)
    return { id: item.id, mesh, tip, home }
  })
}
/** Louvred exhaust vent high on the wall above the bucket. */
function vent(c: Config, m: Material, g: Batch) {
  const { w } = dimensions(c),
    v = ventSpot(c),
    W = 0.5,
    H = 0.34
  g.box(w - 0.033, v.y, v.z, 0.012, H - 0.04, W - 0.04, S.Black, 1, 0)
  for (const sign of [-1, 1]) {
    g.box(
      w - 0.05,
      v.y + (sign * (H - 0.04)) / 2,
      v.z,
      0.05,
      0.04,
      W,
      S.Wood,
      1.15,
      0.008,
    )
    g.box(
      w - 0.05,
      v.y,
      v.z + (sign * (W - 0.04)) / 2,
      0.05,
      H,
      0.04,
      S.Wood,
      1.15,
      0.008,
    )
  }
  // Brass slide that moves the louvres
  g.box(
    w - 0.076,
    v.y,
    v.z + W / 2 + 0.035,
    0.008,
    0.27,
    0.018,
    S.Black,
    1,
    0.002,
  )
  const node = new TransformNode('vent', m.getScene())
  const slat = new Batch()
  slat.box(0, 0, 0, 0.007, 0.052, W - 0.07, S.Wood, 0.95, 0.002)
  const blade = slat.build('vent louvre', m)
  const slats: Mesh[] = []
  for (let i = 0; i < 6; i++) {
    const mesh = i ? blade.clone('vent louvre ' + i, node) : blade
    mesh.parent = node
    mesh.position.set(w - 0.052, v.y - 0.115 + i * 0.046, v.z)
    slats.push(mesh)
  }
  const k = new Batch()
  k.box(0, 0, 0, 0.03, 0.045, 0.034, S.Brass, 1.1, 0.008)
  k.rod(new V(-0.014, 0, 0), new V(-0.058, 0, 0), 0.013, S.Brass, 1.2, 0.017)
  k.oval(-0.062, 0, 0, 0.02, 0.02, 0.02, S.Brass, 1.3)
  const knob = k.build('vent slide', m)
  knob.parent = node
  return { node, slats, knob, base: v.y - 0.115 }
}
export function furnish(c: Config, m: Material) {
  const g = new Batch(),
    box = g.box.bind(g),
    rod = g.rod.bind(g),
    cyl = g.cyl.bind(g),
    oval = g.oval.bind(g),
    rand = g.rnd
  const { w, rear, door, southLength, sx: x, sz: z, bx, bz } = dimensions(c),
    W = c.width,
    D = c.depth,
    mid = 2 - D / 2
  const wood = S.Wood,
    dark = S.Black,
    metal = S.Steel,
    glow = S.Glow,
    brass = S.Brass,
    stone = S.Slate
  const paneL = -w + 0.19,
    paneR = w - 1.6,
    paneW = paneR - paneL,
    center = (paneL + paneR) / 2
  // Dark substructure behind the gaps between planks
  box(0, -0.045, mid, W, 0.06, D, dark, 1, 0)
  box(0, 2.722, mid, W, 0.05, D, dark, 1, 0)
  box(0, 0.438, 2.064, W, 0.94, 0.06, dark, 1, 0)
  box(0, 2.53, 2.064, W, 0.272, 0.06, dark, 1, 0)
  box(-w + 0.088, 1.64, 2.064, 0.176, 1.5, 0.06, dark, 1, 0)
  box(w - 0.797, 1.64, 2.064, 1.594, 1.5, 0.06, dark, 1, 0)
  // Tongue and groove cladding
  function backWall(y: number, h: number, z: number, thickness: number, s: S) {
    for (const dir of [-1, 1]) {
      const edge = door + dir * 0.52
      box((dir * w + edge) / 2, y, z, w - dir * edge, h, thickness, s, 0.86)
    }
  }
  backWall(1.05, 2.1, rear - 0.06, 0.1, dark)
  box(0, 2.4, rear - 0.06, W, 0.6, 0.1, dark)
  for (const dir of [-1, 1]) box(dir * (w + 0.06), 1.3, mid, 0.1, 2.7, D, dark)
  for (let i = 0; i < 20; i++) {
    const h = 2.65 / 20,
      y = (i + 0.5) * h
    for (const dir of [-1, 1])
      box(dir * w, y, mid, 0.055, h - 0.002, D, wood, 0.93)
    if (i < 16) backWall(y, h - 0.002, rear, 0.055, wood)
    else box(0, y, rear, W, h - 0.002, 0.055, wood, 0.86)
    if (i < 7 || i >= 18 || !c.window) box(0, y, 2, W, h - 0.002, 0.055, wood)
    else {
      box((paneL - w) / 2, y, 2, paneL + w, h - 0.002, 0.055)
      box((w + paneR) / 2, y, 2, w - paneR, h - 0.002, 0.055)
    }
  }
  if (!c.window) box(0, 1.65, 2.064, W, 1.56, 0.06, dark, 1, 0)
  if (c.window) {
    for (const q of [paneL, paneR]) {
      box(q, 1.655, 1.983, 0.061, 1.52, 0.183, dark)
      box(q, 1.655, 1.884, 0.098, 1.54, 0.063, wood, 0.82)
    }
    for (const h of [0.928, 2.385]) {
      box(center, h, 1.99, paneW, 0.06, 0.175, dark)
      box(center, h, 1.86, paneW + 0.2, 0.075, h < 1 ? 0.29 : 0.105, wood, 1.2)
    }
  }
  for (let i = 0, n = Math.ceil(W / 0.125); i < n; i++) {
    box(
      -w + ((i + 0.5) * W) / n,
      2.66,
      mid,
      W / n - 0.003,
      0.055,
      D,
      wood,
      0.78,
    )
    box(
      -w + ((i + 0.5) * W) / n,
      0.005,
      mid,
      W / n - 0.003,
      0.04,
      D,
      wood,
      0.61,
    )
  }
  // Outward-opening door with handles on both sides.
  const panel = new Batch()
  panel.box(-0.51, 1.055, 0, 1.02, 2.1, 0.058, dark)
  for (const a of [-1, 1]) {
    for (let i = 0; i < 9; i++)
      panel.box(
        -0.51 + (i - 4) * 0.112,
        1.056,
        0.042 * a,
        0.11,
        2.095,
        0.035,
        wood,
        1.14,
      )
    box(door + 0.542 * a, 1.08, rear - 0.04, 0.076, 2.16, 0.244, wood, 0.66)
    for (const h of [0.88, 1.27])
      panel.box(-0.89, h, 0.1 * a, 0.04, 0.04, 0.115, metal)
    panel.cyl(-0.89, 1.08, 0.157 * a, 0.03, 0.55, wood)
    panel.box(-0.51, 1.08 + a * 0.82, -0.079, 1, 0.075, 0.05, wood, 0.83)
  }
  box(door, 2.147, rear - 0.04, 1.16, 0.1, 0.245, wood, 0.75)
  const entry = panel.build('cedar entrance', m)
  entry.position.set(door + 0.51, 0, rear - 0.034)
  function bench(
    cx: number,
    cz: number,
    len: number,
    angle: number,
    back: boolean,
  ) {
    const b = (
      xx: number,
      y: number,
      d: number,
      L: number,
      H: number,
      B: number,
      s = wood,
      t = 1.19,
    ) =>
      box(
        cx + xx * Math.cos(angle) + d * Math.sin(angle),
        y,
        cz - xx * Math.sin(angle) + d * Math.cos(angle),
        L,
        H,
        B,
        s,
        t,
        0.009,
        angle,
      )
    for (let i = 0; i < 6; i++) b(0, 0.757, 0.28 - i * 0.114, len, 0.067, 0.105)
    b(0, 0.686, -0.29, len, 0.088, 0.09)
    for (let i = 0; i < 5; i++)
      b(0, 0.59 - i * 0.102, -0.26, len, 0.087, 0.055, wood, 0.73)
    b(0, 0.64, -0.299, len - 0.04, 0.009, 0.012, glow, 1.2)
    if (back) {
      for (let i = 0; i < 3; i++)
        b(0, 1.01 + i * 0.135, 0.25, len, 0.111, 0.063)
      b(0, 1.326, 0.29, len - 0.1, 0.01, 0.021, glow)
    }
    for (let j = 0; j <= Math.ceil(len / 1.25); j++) {
      const p = (j / Math.ceil(len / 1.25) - 0.5) * (len - 0.18)
      b(p, 0.37, -0.184, 0.079, 0.69, 0.072, wood, 0.7)
      if (back) b(p, 1.07, 0.293, 0.059, 0.488, 0.052, wood, 0.8)
    }
    for (const a of [-1, 1])
      b(a * (len / 2 - 0.022), 0.355, 0, 0.044, 0.65, 0.63, wood, 0.8)
  }
  bench(-w + 0.385, mid, D - 0.08, -pi / 2, true)
  const bl = W - 2.51
  if (c.layout > 0) bench(-w + 0.73 + bl / 2, 1.6, bl, 0, false)
  if (c.layout > 1)
    bench(-w + 0.73 + southLength / 2, rear + 0.397, southLength, pi, true)
  const lower = D - (c.layout > 0 ? 1.18 : 0.09) - (c.layout > 1 ? 0.78 : 0.09)
  const lm = rear + (c.layout > 1 ? 0.78 : 0.09) + lower / 2
  for (let i = 0; i < 4; i++)
    box(-w + 0.784 + i * 0.106, 0.365, lm, 0.099, 0.063, lower, wood, 1.17)
  for (const j of [-1, 1])
    box(
      -w + 0.938,
      0.181,
      lm + j * (lower * 0.5 - 0.092),
      0.38,
      0.33,
      0.079,
      wood,
      0.7,
    )
  box(-w + 1.073, 0.302, lm, 0.079, 0.074, lower, wood)
  if (c.layout > 0) {
    for (let i = 0; i < 4; i++)
      box(-0.52, 0.365, 0.874 + i * 0.106, bl - 0.44, 0.063, 0.099, wood, 1.17)
    for (const j of [-1, 1])
      box(
        -0.52 + j * (bl * 0.5 - 0.3),
        0.181,
        1.035,
        0.079,
        0.33,
        0.38,
        wood,
        0.7,
      )
    box(-0.52, 0.302, 0.87, bl - 0.44, 0.074, 0.079, wood)
  }
  // Split slate fire surround
  const span = 1.48
  for (let i = 0; i < 27; i++) {
    const n = 3 + Math.floor(rand() * 3)
    for (let j = 0; j < n; j++) {
      const a = span / n
      box(
        w - span + (j + 0.5) * a,
        0.049 + i * 0.098,
        1.935 - rand() * 0.021,
        a - 0.004,
        0.094,
        0.084,
        stone,
        0.68 + rand() * 0.65,
        0.006,
      )
    }
  }
  box(x, 0.049, z, 1.115, 0.055, 1.23, stone, 1.05, 0.014)
  // cast iron wood heater, heat shield, flue
  cyl(x, 1.82, z + 0.218, 0.128, 1.74, metal, 0.85)
  for (const y of [1.12, 1.21, 2.28, 2.54, 2.59])
    cyl(x, y, z + 0.218, y > 2.5 ? 0.195 : 0.14, 0.035, metal)
  for (const a of [-1, 1])
    for (const b of [-1, 1])
      box(x + a * 0.317, 0.151, z + b * 0.26, 0.08, 0.165, 0.075, metal)
  // Leave the front of the casting open for a recessed firebox.
  // A deep, hollow casting. Leave the line of sight from the hatch to the rear clear.
  box(x, 0.552, z + 0.304, 0.83, 0.797, 0.138, metal, 0.89, 0.021)
  for (const sign of [-1, 1]) {
    box(
      x + sign * 0.342,
      0.552,
      z - 0.014,
      0.146,
      0.797,
      0.531,
      metal,
      0.89,
      0.016,
    )
    box(
      x,
      0.533 + sign * 0.286,
      z - 0.014,
      0.556,
      0.188,
      0.531,
      metal,
      0.83,
      0.011,
    )
    for (let i = 0; i < 6; i++)
      box(
        x + sign * 0.264,
        0.533,
        z - 0.23 + i * 0.077,
        0.018,
        0.382,
        0.018,
        metal,
        1.12,
      )
  }
  for (const sign of [-1, 1]) {
    box(x + sign * 0.34, 0.532, z - 0.304, 0.15, 0.55, 0.14, metal)
    box(
      x + sign * 0.304,
      0.532,
      z - 0.403,
      0.081,
      0.532,
      0.148,
      metal,
      1.14,
      0.012,
    )
    box(x, 0.532 + sign * 0.22, z - 0.403, 0.55, 0.09, 0.148, metal, 1.08, 0.01)
  }
  box(x, 0.274, z - 0.304, 0.82, 0.16, 0.14, metal)
  box(x, 0.823, z - 0.304, 0.82, 0.234, 0.14, metal)
  for (let j = 0; j < 20; j++) {
    const k = (j - 9.5) * 0.041
    if (Math.abs(k) > 0.27)
      box(x + k, 0.602, z - 0.377, 0.025, 0.703, 0.028, metal, 0.75)
    else {
      box(x + k, 0.292, z - 0.377, 0.025, 0.106, 0.028, metal, 0.75)
      box(x + k, 0.83, z - 0.377, 0.025, 0.242, 0.028, metal, 0.75)
    }
    for (const a of [-1, 1])
      box(x + a * 0.423, 0.6, z + k * 0.87, 0.033, 0.71, 0.023, metal, 0.88)
  }
  for (const h of [0.212, 0.795, 0.951])
    box(x, h, z, 0.897, 0.043, 0.813, metal, 1.4, 0.013)
  for (const [depth, layer] of [
    [0.226, 1],
    [-0.114, 2],
    [-0.306, 3],
  ])
    box(x, 0.532, z + depth, 0.537, 0.367, 0.002, S.Fire, layer, 0)
  const hearth = new Batch()
  for (let j = -5; j <= 5; j++) {
    box(
      x + j * 0.046,
      0.378,
      z - 0.165,
      0.015,
      0.017,
      0.655,
      metal,
      1.42,
      0.004,
    )
    box(
      x + j * 0.046,
      0.404,
      z - 0.487,
      0.012,
      0.055,
      0.013,
      metal,
      1.36,
      0.003,
    )
  }
  box(x, 0.378, z - 0.49, 0.514, 0.017, 0.02, metal, 1.4)
  for (let i = 0; i < 55; i++) {
    hearth.oval(
      x + hearth.rnd() * 0.49 - 0.245,
      0.376,
      z + 0.142 - hearth.rnd() * 0.611,
      0.017,
      0.014,
      0.017,
      S.Coal,
      0,
      0.32,
      hearth.rnd(),
      0,
      8,
    )
  }
  for (const [slot, y, depth, slant] of [
    [1, 0.442, 0.322, 0.008],
    [2, 0.438, 0.157, -0.007],
    [3, 0.518, 0.246, -0.016],
    [4, 0.443, 0.001, 0.012],
    [5, 0.532, 0.064, 0.014],
  ]) {
    hearth.split(
      new V(x - 0.218, y - slant, z - depth - 0.011),
      new V(x + 0.216, y + slant, z - depth + 0.011),
      0.102,
      slot * 2.82 + 0.37,
      slot,
    )
  }
  const firebox = hearth.build('fuel and ember bed', m)
  const frame = new Batch()
  for (const sign of [-1, 1]) {
    frame.box(0.29 + sign * 0.273, 0, 0, 0.03, 0.398, 0.033, metal, 1.3)
    frame.box(0.29, sign * 0.185, 0, 0.56, 0.029, 0.033, metal, 1.3)
    frame.box(0.29 + sign * 0.273, 0, -0.021, 0.009, 0.374, 0.013, brass)
    frame.box(0.29, sign * 0.181, -0.021, 0.552, 0.009, 0.013, brass)
    frame.box(0.594, 0.126 * sign, -0.04, 0.033, 0.031, 0.12, metal)
    cyl(x - 0.3, 0.53 + sign * 0.125, z - 0.492, 0.024, 0.088, metal)
  }
  frame.cyl(0.594, 0, -0.104, 0.025, 0.322, wood, 1.24)
  const hatch = frame.build('firebox door', m)
  hatch.position.set(x - 0.29, 0.532, z - 0.511)
  for (let j = -4; j <= 4; j++)
    box(x + j * 0.043, 0.262, z - 0.469, 0.024, 0.044, 0.01, dark)
  // Hinged air intake below the firebox. Its angle shows the chimney draft.
  const intake = new Batch()
  intake.box(0, 0.05, -0.006, 0.44, 0.1, 0.012, metal, 1.25, 0.003)
  for (let j = -4; j <= 4; j++)
    intake.box(j * 0.043, 0.055, -0.013, 0.012, 0.06, 0.004, brass, 0.8, 0.001)
  intake.rod(
    new V(0.15, 0.075, -0.012),
    new V(0.15, 0.075, -0.05),
    0.009,
    brass,
  )
  intake.oval(0.15, 0.075, -0.055, 0.017, 0.017, 0.017, brass, 1.2)
  intake.rod(new V(-0.21, 0, -0.004), new V(0.21, 0, -0.004), 0.006, brass)
  const flap = intake.build('air intake', m)
  flap.position.set(x, 0.226, z - 0.476)
  for (let layer = 0; layer < 2; layer++)
    for (let i = -3; i <= 3; i++)
      for (let j = -2; j <= 2; j++) {
        if (j > 0 && Math.abs(i) <= 1) continue
        if (layer && rand() > 0.72) continue
        oval(
          x + i * 0.118 + rand() * 0.04 - 0.02,
          0.981 + layer * 0.072 + rand() * 0.041 - Math.abs(i) * 0.012,
          z + j * 0.142,
          0.082 + rand() * 0.022,
          0.06 + rand() * 0.036,
          0.093,
          S.Rock,
          0.76 + rand() * 0.75,
          0.25,
          rand() - 0.5,
          rand() * 3,
          16,
        )
      }
  // Stove guard rail
  for (const sign of [-1, 1]) {
    for (const j of [-1, 1])
      box(
        x + sign * 0.553,
        0.469,
        z + j * 0.496,
        0.062,
        0.795,
        0.065,
        wood,
        1.12,
      )
    for (const h of [0.64, 0.86])
      box(x + sign * 0.553, h, z, 0.09, 0.072, 1.105, wood, 1.15, 0.011)
  }
  // wall sconces
  for (const dir of [-1, 1])
    for (const p of [1.46, rear + 0.5]) {
      box(dir * (w - 0.061), 1.75, p, 0.07, 0.558, 0.293, dark)
      cyl(dir * (w - 0.117), 1.75, p, 0.09, 0.449, glow)
      for (let i = -4; i <= 4; i++)
        box(
          dir * (w - 0.221),
          1.75 + i * 0.057,
          p,
          0.034,
          0.033,
          0.292,
          wood,
          1.04,
        )
      for (const q of [-1, 1])
        box(dir * (w - 0.158), 1.75, p + q * 0.14, 0.16, 0.51, 0.025, wood)
    }
  // Wall thermometer
  rod(
    new V(w - 0.04, 1.69, 0.294),
    new V(w - 0.099, 1.69, 0.294),
    0.202,
    wood,
    1.35,
    0.202,
    64,
  )
  rod(
    new V(w - 0.1, 1.69, 0.294),
    new V(w - 0.114, 1.69, 0.294),
    0.17,
    S.Clock,
    1,
    0.17,
    64,
  )
  // Stool, coopered bucket and iron bands
  for (const a of [-1, 1])
    for (const b of [-1, 1])
      box(bx + a * 0.196, 0.224, bz + b * 0.193, 0.067, 0.393, 0.067)
  for (let j = -2; j <= 2; j++)
    box(bx, 0.44, bz + j * 0.108, 0.565, 0.056, 0.104, wood, 1.18)
  cyl(bx, 0.614, bz, 0.171, 0.29, dark, 1, 0.209, false)
  for (let i = 0; i < 26; i++) {
    const a = (i / 13) * pi
    box(
      bx + 0.202 * Math.sin(a),
      0.624,
      bz + 0.202 * Math.cos(a),
      0.049,
      0.318,
      0.028,
      wood,
      1.15,
      0.004,
      a,
      0,
      0.1,
    )
  }
  for (const h of [0.511, 0.716])
    cyl(
      bx,
      h,
      bz,
      0.222 + (h - 0.6) * 0.1,
      0.035,
      metal,
      1.36,
      0.226 + (h - 0.6) * 0.1,
      false,
    )
  for (let i = 0; i < 24; i++) {
    const p = (k: number) =>
      new V(
        bx + 0.226 * Math.cos((k * pi) / 24),
        0.728 + 0.292 * Math.sin((k * pi) / 24),
        bz + 0.07 * Math.sin((k * pi) / 24),
      )
    rod(
      p(i),
      p(i + 1),
      i > 8 && i < 15 ? 0.021 : 0.008,
      i > 8 && i < 15 ? wood : metal,
    )
  }
  cyl(bx, 0.486, bz, 0.18, 0.012, wood, 0.45)
  const water = new Batch()
  water.cyl(0, 0, 0, 0.194, 0.006, S.Water)
  const bucket = water.build('bucket level', m)
  bucket.position.set(bx, 0.718, bz)
  const l = new Batch()
  l.cyl(0, 0, 0, 0.079, 0.096, brass, 1, 0.114, false)
  l.cyl(0, -0.045, 0, 0.08, 0.009, brass)
  l.cyl(0, 0.048, 0, 0.117, 0.012, brass, 1, 0.118, false)
  l.rod(new V(0.081, 0.005, 0), new V(0.61, 0.36, 0), 0.014, wood, 1.35, 0.023)
  l.rod(new V(0.088, 0.012, 0), new V(0.19, 0.08, 0), 0.019, brass, 1, 0.021)
  const ladle = l.build('ladle', m)
  // Rolled towels with bound ends
  if (c.towels) {
    for (const [dy, dz] of [
      [0, 0],
      [0, 0.236],
      [0.195, 0.118],
    ]) {
      const zz = 0.025 + dz,
        xx = -w + 0.401
      rod(
        new V(xx - 0.234, 0.909 + dy, zz),
        new V(xx + 0.234, 0.909 + dy, zz),
        0.117,
        S.Fabric,
        1,
        0.117,
        48,
      )
      for (let j = 0; j < 4; j++)
        rod(
          new V(xx + 0.235 + j * 0.001, 0.909 + dy, zz),
          new V(xx + 0.236 + j * 0.001, 0.909 + dy, zz),
          0.103 - j * 0.027,
          S.Fabric,
          0.94 - j * 0.075,
          0.103 - j * 0.027,
          40,
        )
      for (const i of [0, 0.023])
        rod(
          new V(xx + 0.128 + i, 0.909 + dy, zz),
          new V(xx + 0.141 + i, 0.909 + dy, zz),
          0.118,
          S.Fabric,
          0.55,
          0.118,
          48,
        )
    }
  }
  if (c.greenery) {
    const px = -w + 0.385,
      pz = 1.57
    cyl(px, 0.923, pz, 0.106, 0.26, stone, 1.13, 0.14)
    for (let i = 0; i < 25; i++) {
      const a = rand() * 6.28,
        rad = rand() * 0.32,
        h = 1.27 + rand() * 0.445
      const base = new V(px, 1.04, pz),
        tip = new V(px + Math.sin(a) * rad, h, pz + Math.cos(a) * rad)
      rod(base, tip, 0.004, wood, 0.61, 0.001, 5)
      for (let j = 0; j < 11; j++) {
        const p = V.Lerp(base, tip, 0.21 + j * 0.078)
        oval(
          p.x + (j % 2 ? 0.037 : -0.037),
          p.y,
          p.z,
          0.062,
          0.023,
          0.032,
          S.Leaf,
          0.6 + rand() * 0.8,
          0.18,
          j % 2 ? 0.72 : -0.72,
          rand() * 3,
          6,
        )
      }
    }
  }
  // Brass tap and a reachable rack by the entry.
  rod(
    new V(w - 0.033, 1.22, bz + 0.051),
    new V(w - 0.094, 1.22, bz + 0.051),
    0.074,
    brass,
  )
  rod(
    new V(w - 0.08, 1.22, bz + 0.051),
    new V(bx + 0.115, 1.22, bz + 0.051),
    0.018,
    brass,
  )
  cyl(bx + 0.115, 1.181, bz + 0.051, 0.025, 0.113, brass)
  cyl(w - 0.173, 1.262, bz + 0.051, 0.019, 0.106, metal)
  box(w - 0.173, 1.324, bz + 0.051, 0.052, 0.034, 0.18, wood, 1.24)
  const rack = rear + 0.556
  for (const sign of [-1, 1])
    box(w - 0.275, 0.435, rack + sign * 0.342, 0.48, 0.803, 0.037, metal)
  for (const h of [0.111, 0.843])
    box(w - 0.275, h, rack, 0.504, 0.058, 0.746, wood, 0.9)
  let stock = 0
  function stocked(from: number) {
    stock++
    for (let i = from; i < g.vertices; i++) g.color[4 * i + 3] = 10 + stock
  }
  for (let row = 0; row < 5; row++)
    for (let j = 0; j < 5 - (row % 2); j++) {
      const logZ = rack + (j - 2) * 0.128 + (row % 2) * 0.064
      const h = 0.214 + row * 0.122
      const from = g.vertices
      g.split(
        new V(w - 0.503 - rand() * 0.052, h, logZ),
        new V(w - 0.061, h, logZ),
        0.091,
        ((row + j) % 2) * pi,
      )
      stocked(from)
    }
  // Stacked birch logs
  for (let j = 0; j < 4; j++)
    for (let k = 0; k < 3 - (j % 2); k++) {
      const xx = w - 0.453 + k * 0.142 + (j % 2) * 0.072
      const from = g.vertices
      g.split(
        new V(xx, 0.131 + j * 0.129, 1.17 + rand() * 0.085),
        new V(xx, 0.131 + j * 0.129, 1.74),
        0.102,
        j * pi,
      )
      stocked(from)
    }
  const log = new Batch()
  log.split(new V(-0.218, 0, 0), new V(0.218, 0, 0))
  const shelf = bottles(c, m, g)
  const louvres = vent(c, m, g)
  const kettle = new Batch()
  kettle.cyl(0, 0, 0, 0.115, 0.141, metal, 1.31, 0.137, false)
  kettle.cyl(0, -0.068, 0, 0.115, 0.008, dark)
  for (const a of [-1, 1])
    kettle.box(0.144 * a, 0.023, 0, 0.084, 0.022, 0.042, wood)
  const pot = kettle.build('snow melting pot', m)
  pot.position.set(x + 0.27, 1.184, z + 0.14)
  const heap = new Batch()
  heap.oval(0, 0, 0, 0.117, 0.127, 0.117, S.Fabric, 1.5, 0.18)
  const snow = heap.build('snow reserve', m)
  snow.position.set(x + 0.27, 1.18, z + 0.14)
  const melt = new Batch()
  melt.cyl(0, 0, 0, 0.122, 0.005, S.Water)
  const potWater = melt.build('melting pot water', m)
  potWater.position.set(x + 0.27, 1.15, z + 0.14)
  const room = g.build('sauna', m)
  const exterior = lakeside(c, m)
  const gear = equipment(c, m, yard(c.level))
  const speaker = buildSpeaker(c, m)
  return {
    entry,
    exterior,
    gear,
    speaker,
    firebox,
    pot,
    snow,
    potWater,
    flap,
    vent: louvres.node,
    louvres,
    bottles: shelf,
    room,
    bucket,
    ladle,
    hatch,
    log: log.build('split firewood', m),
  }
}
