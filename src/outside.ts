import { Batch, Surface as S, V, pi } from './geometry'
import { dimensions, type Config } from './model'
import { channel, ground, waterline, yard } from './levels'
import type { Material } from '@babylonjs/core/Materials/material'

export function lakeside(c: Config, m: Material) {
  const { w, rear, door, porchTowels, sx, sz } = dimensions(c)
  const land = yard(c.level)
  const { stump, table, stack, tub, stove } = land
  const g = new Batch(),
    rand = g.rnd
  g.seed = land.seed
  const box = g.box.bind(g),
    rod = g.rod.bind(g),
    cyl = g.cyl.bind(g)
  const wood = S.Wood,
    iron = S.Steel,
    brass = S.Brass
  // The same sky encloses the whole site, including the view from the window.
  const sky = new Batch()
  sky.box(0, 0, 0, 84, 76, 84, S.Glass, 1, 0)
  const grid = (
    x0: number,
    z0: number,
    n: number,
    k: number,
    step: number,
    s: S,
    height: (x: number, z: number) => number,
  ) => {
    const start = g.vertices
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= k; j++) {
        const x = x0 + i * step,
          z = z0 + j * step,
          y = height(x, z)
        const normal = new V(
          height(x - 0.06, z) - height(x + 0.06, z),
          0.12,
          height(x, z - 0.06) - height(x, z + 0.06),
        ).normalize()
        g.vertex(new V(x, y, z), normal, x, z, s, 1)
        if (i && j) g.quad(start + (i - 1) * (k + 1) + j - 1, k + 1)
      }
  }
  grid(-24, -24, 160, 96, 0.3, S.Terrain, (x, z) => ground(land, x, z))
  grid(-20, -20, 100, 90, 0.4, S.Creek, () => waterline)
  // Low shoreline boulders, snow shelves and rushes along the creek.
  for (let i = 0; i < 235; i++) {
    const z = i < 110 ? 3.47 + rand() * 0.63 : rand() * 18 - 14
    const x =
      i < 110
        ? rand() * 33 - 16
        : channel(land, z) + (i % 2 ? 1 : -1) * (1.78 + rand() * 0.61)
    if (i < 110 && Math.abs(x - channel(land, z)) < 1.8) continue
    const y = Math.max(ground(land, x, z) - 0.06, waterline - 0.16),
      r = 0.102 + rand() ** 3 * 0.33
    g.oval(
      x,
      y - 0.085,
      z,
      r * 1.35,
      r,
      r * 0.91,
      S.Bank,
      0.65 + rand() * 0.42,
      0.29,
      0,
      rand() * 3,
      8,
    )
    if (i % 3 === 0)
      for (let j = 0; j < 8; j++) {
        const t = new V(
          x + rand() * 0.29,
          y + 0.1 + rand() * 0.39,
          z + 0.17 * rand(),
        )
        rod(new V(x, y - 0.04, z), t, 0.005, S.Trunk, 2, 0.002, 4, false)
        if (j % 3 === 0)
          rod(t, t.add(new V(0.02, 0.086, 0)), 0.012, S.Trunk, 1, 0.008, 5)
      }
  }
  for (let i = 0; i < 86; i++) {
    const z = rand() * 17 - 14,
      x = channel(land, z) + (i % 2 ? 1 : -1) * (1.61 + rand() * 0.45)
    g.oval(
      x,
      waterline - 0.028,
      z,
      0.15 + rand() * 0.37,
      0.067,
      0.25 + rand() * 0.51,
      S.Ice,
      1,
      0.16,
      0,
      0,
      8,
    )
  }
  // Rustic porch, gable, overlapping exterior boards and chimney.
  const mid = (rear + 2) / 2
  for (const sign of [-1, 1]) {
    for (let j = 0; j < 20; j++) {
      const y = (j + 0.5) * 0.133
      box(sign * (w + 0.133), y, mid, 0.055, 0.131, c.depth + 0.32, wood, 0.68)
      const end = door + sign * 0.575
      if (j > 15) {
        if (sign === 1) box(0, y, rear - 0.132, w * 2, 0.131, 0.052, wood, 0.78)
      } else
        box(
          (end + w * sign) / 2,
          y,
          rear - 0.132,
          w - sign * end,
          0.131,
          0.052,
          wood,
          0.78,
        )
      if (!c.window || j < 7 || j >= 18) {
        if (sign === 1) box(0, y, 2.13, w * 2, 0.131, 0.055, wood, 0.69)
      } else {
        const len = sign < 0 ? 0.19 : 1.6
        box(sign * (w - len / 2), y, 2.13, len, 0.131, 0.055, wood, 0.68)
      }
    }
    for (const z of [rear - 0.14, 2.14]) {
      box(sign * w, 1.31, z, 0.17, 2.83, 0.18, wood, 1.14)
      for (let j = 0; j < 9; j++) {
        const span = (w + 0.12) * (1 - j / 9)
        box(
          (sign * span) / 2,
          2.72 + j * 0.113,
          z,
          span,
          0.116,
          0.14,
          wood,
          0.83,
        )
      }
    }
    const slope = Math.atan(1.02 / (w + 0.12))
    const len = (w + 0.62) / Math.cos(slope)
    for (const [dy, mat] of [
      [0, iron],
      [0.099, S.RoofSnow],
    ] as const)
      box(
        (sign * (w + 0.62)) / 2,
        3.8 - (w + 0.62) * 0.5 * Math.tan(slope) + dy,
        mid - 0.34,
        len,
        0.13,
        c.depth + 1.66,
        mat,
        1,
        0.01,
        0,
        -sign * slope,
      )
    for (const z of [rear - 1.18, 2.49])
      box(
        (sign * (w + 0.62)) / 2,
        3.74 - (w + 0.62) * 0.5 * Math.tan(slope),
        z,
        len,
        0.21,
        0.115,
        wood,
        1,
        0.01,
        0,
        -sign * slope,
      )
    box(sign * (w - 0.29), 1.31, rear - 1.04, 0.15, 2.77, 0.15, wood, 1)
    rod(
      new V(sign * (w - 0.29), 2.02, rear - 1.04),
      new V(sign * (w - 1), 2.84, rear - 1.04),
      0.073,
      wood,
      0.85,
      0.073,
      6,
    )
  }
  for (let i = 0; i < 10; i++)
    box(
      0,
      -0.045,
      rear - 0.22 - i * 0.151,
      2 * w + 0.42,
      0.12,
      0.147,
      wood,
      0.92,
    )
  box(0, -0.11, rear - 1.83, 2 * w + 0.42, 0.12, 0.34, wood, 0.84)
  cyl(sx, 3.72, sz + 0.218, 0.143, 1.97, iron)
  cyl(sx, 4.7, sz + 0.218, 0.218, 0.088, iron)
  cyl(sx, 4.85, sz + 0.218, 0.259, 0.095, iron, 0.91, 0.08)
  // A string of warm filament bulbs hangs in a catenary under the eave.
  const bulb = (u: number) =>
    new V((w - 0.27) * (u * 2 - 1), 2.28 + 0.32 * (2 * u - 1) ** 2, rear - 1.08)
  for (let j = 0; j < 20; j++) {
    const p = bulb(j / 20)
    rod(p, bulb((j + 1) / 20), 0.008, iron, 1, 0.008, 5, false)
    cyl(p.x, p.y - 0.027, p.z, 0.019, 0.058, brass)
    g.oval(p.x, p.y - 0.078, p.z, 0.035, 0.048, 0.035, S.Lantern, 1, 0, 0, 0, 8)
  }
  function lantern(x: number, y: number, z: number) {
    for (const dir of [-1, 1]) {
      cyl(x, y + dir * 0.127, z, 0.108, 0.041, iron, 1, 0.116)
      for (const side of [-1, 1])
        cyl(x + dir * 0.069, y, z + side * 0.069, 0.009, 0.245, brass)
    }
    cyl(x, y, z, 0.079, 0.218, S.Lantern)
    cyl(x, y + 0.176, z, 0.146, 0.067, iron, 1, 0.052)
  }
  lantern(door - 0.8, 1.64, rear - 0.297)
  if (c.towels) {
    // Two striped towels draped over a brass rail on the porch wall.
    const { x, y, z } = porchTowels
    const rail = y + 0.31
    for (const side of [-1, 1]) {
      const end = x + side * 0.31
      box(end, rail, z + 0.09, 0.047, 0.095, 0.17, wood, 1.2)
    }
    rod(new V(x - 0.35, rail, z), new V(x + 0.35, rail, z), 0.021, brass)
    for (const side of [-1, 1]) {
      const start = g.pos.length / 3
      for (let i = 0; i <= 20; i++) {
        const u = i / 20
        const fold = u * 5 * pi
        for (let j = 0; j <= 10; j++) {
          const a = pi * (Math.max(1, Math.min(9, j)) - 1) / 8
          const drop = j === 0 ? 0.48 : j === 10 ? 0.61 + side * 0.045 : 0
          const r = 0.038 + 0.008 * Math.sin(fold)
          const p = new V(x + side * 0.144 + (u - 0.5) * 0.26,
            rail + r * Math.sin(a) - drop * (1 + 0.015 * Math.cos(fold)),
            z + r * Math.cos(a))
          const n = new V(-0.48 * Math.cos(fold), Math.sin(a), Math.cos(a)).normalize()
          g.vertex(p, n, u, j === 0 ? 0 : j === 10 ? 1 : 0.4 + j * 0.013, S.Cloth, 1, 1)
          if (i && j) g.quad(start + (i - 1) * 11 + j - 1, 11)
        }
      }
    }
  }
  for (const [x, z] of [
    [-4.25, -4.8],
    [-4.32, 0.56],
    [1.2, -9.6],
    [5, -3],
    [stump.x + 0.96, stack.z],
  ]) {
    box(x, 0.34, z, 0.132, 1.04, 0.132, wood)
    lantern(x, 1.01, z)
  }
  // Covered woodpile. The round on the chopping block is a separate mesh.
  const { x: lx, z: lz } = stack
  for (const sign of [-1, 1])
    for (const dir of [-1, 1])
      box(lx + sign * 0.97, 0.59, lz + dir * 0.32, 0.094, 1.49, 0.094, wood)
  box(lx, 0.034, lz, 2.04, 0.1, 0.79, wood)
  box(lx, 1.32, lz, 2.29, 0.1, 1.05, wood, 0.65, 0.005, 0, 0, -0.13)
  box(lx, 1.389, lz, 2.29, 0.073, 1.05, S.RoofSnow, 1, 0.005, 0, 0, -0.13)
  for (let i = 0; i < 7; i++)
    for (let j = 0; j < 5; j++) {
      const x = lx + (i - 3) * 0.255,
        y = 0.21 + j * 0.218,
        z = lz + 0.28 + rand() * 0.07
      rod(
        new V(x, y, lz - 0.29),
        new V(x, y, z),
        0.121,
        S.Bark,
        1,
        0.122,
        10,
        false,
      )
      rod(
        new V(x, y, z - 0.004),
        new V(x, y, z),
        0.118,
        S.EndGrain,
        2,
        0.118,
        10,
      )
    }
  const { x: ax, z: az } = stump
  cyl(ax, 0.222, az, 0.334, 0.68, S.Trunk, 1.28, 0.302, true, 16)
  cyl(ax, 0.564, az, 0.299, 0.012, S.EndGrain, 2)
  for (let j = 0; j < 66; j++) {
    const a = rand() * pi * 2,
      r = 0.33 + rand() * 0.54,
      x = ax + r * Math.sin(a),
      z = az + r * Math.cos(a)
    box(
      x,
      ground(land, x, z) + 0.018,
      z,
      0.02,
      0.019,
      0.035 + rand() * 0.078,
      wood,
      1.22,
      0,
      a + rand(),
    )
  }
  const billet = new Batch()
  billet.cyl(0, 0.222, 0, 0.146, 0.444, S.Bark, 1, 0.143, true, 14)
  billet.cyl(0, 0.444, 0, 0.14, 0.006, S.EndGrain, 2)
  const round = billet.build('chopping round', m)
  round.position.set(ax, 0.57, az)
  const { x: tx, z: tz } = table
  for (const i of [-1, 1])
    for (const j of [-1, 1])
      box(tx + i * 0.64, 0.308, tz + j * 0.23, 0.085, 0.99, 0.085, wood)
  for (let i = -2; i <= 2; i++)
    box(tx, 0.83, tz + i * 0.14, 1.57, 0.087, 0.135, wood)
  lantern(tx + 0.59, 1.03, tz - 0.11)
  // First-aid box for chopping cuts: red tin, white cross on the lid (left-front, clear of board & beer).
  {
    const from = g.vertices
    box(tx - 0.59, 0.935, tz + 0.18, 0.27, 0.12, 0.18, S.Tint, 1, 0.012)
    g.paint(from, [0.62, 0.05, 0.04])
    const cross = g.vertices
    box(tx - 0.59, 0.9965, tz + 0.18, 0.11, 0.004, 0.032, S.Tint, 1, 0.001)
    box(tx - 0.59, 0.9965, tz + 0.18, 0.032, 0.004, 0.11, S.Tint, 1, 0.001)
    g.paint(cross, [0.95, 0.93, 0.9])
  }
  // Coopered open-air tub, curved iron hoops, steps, heater and door.
  const { x, z } = tub
  for (let i = 0; i < 48; i++) {
    const a = (i * pi) / 24
    box(
      x + Math.sin(a),
      0.426,
      z + Math.cos(a),
      0.132,
      1.12,
      0.112,
      wood,
      1.05,
      0.006,
      a,
    )
    box(
      x + Math.sin(a),
      0.99,
      z + Math.cos(a),
      0.141,
      0.053,
      0.182,
      wood,
      1.34,
      0.009,
      a,
    )
  }
  for (const y of [0.14, 0.76, 0.9])
    cyl(x, y, z, 1.063, 0.052, iron, 1.45, 1.063, false, 64)
  for (let i = 0; i < 3; i++)
    box(x, 0.105 + i * 0.24, z + 1.55 - i * 0.23, 0.83, 0.225, 0.257, wood)
  cyl(x, 0.85, z, 0.945, 0.02, S.Tub, 1, 0.945, true, 64)
  const ox = stove.x,
    oz = stove.z
  box(ox, 0.42, oz - 0.256, 0.61, 1.05, 0.108, iron, 1, 0.012)
  for (const sign of [-1, 1]) {
    box(ox + sign * 0.261, 0.42, oz + 0.046, 0.088, 1.05, 0.53, iron, 1, 0.012)
    box(ox, 0.49 + sign * 0.267, oz + 0.046, 0.446, 0.14, 0.53, iron)
  }
  box(ox, 0.045, oz + 0.046, 0.45, 0.28, 0.53, iron)
  box(ox, 0.878, oz + 0.046, 0.45, 0.13, 0.53, iron)
  for (let i = -4; i <= 4; i++)
    box(ox + i * 0.046, 0.307, oz + 0.062, 0.018, 0.017, 0.507, iron, 1.52)
  cyl(ox, 1.88, oz - 0.12, 0.084, 2.02, iron)
  cyl(ox, 2.91, oz - 0.12, 0.14, 0.056, iron)
  for (const [depth, layer] of [
    [-0.19, 1],
    [0.066, 2],
    [0.181, 3],
  ])
    box(ox, 0.49, oz + depth, 0.439, 0.394, 0.002, S.TubFire, layer, 0)
  const frame = new Batch()
  for (const sign of [-1, 1]) {
    frame.box(-0.25, 0.214 * sign, 0, 0.52, 0.039, 0.043, brass)
    frame.box(-0.25 + 0.242 * sign, 0, 0, 0.041, 0.44, 0.043, iron, 1.43)
    frame.box(-0.25, 0.09 * sign, 0, 0.46, 0.012, 0.018, iron)
  }
  frame.cyl(-0.459, 0, 0.068, 0.025, 0.32, wood)
  const hatch = frame.build('tub hatch', m)
  hatch.position.set(ox + 0.25, 0.49, oz + 0.36)
  const logs = [0, 1, 2].map((i) => {
    const log = new Batch()
    log.split(new V(-0.19, 0, 0), new V(0.19, 0, 0), 0.064, i * pi)
    const mesh = log.build('tub fuel', m)
    mesh.position.set(ox, i === 2 ? 0.437 : 0.359, oz + [0.16, 0.037, 0.103][i])
    return mesh
  })
  const landscape = g.build('lakeshore', m)
  const forest = trees(c, m)
  const can = new Batch()
  can.cyl(0, 0, 0, 0.178, 0.422, iron, 1.72, 0.246, false)
  can.cyl(0, -0.204, 0, 0.179, 0.016, iron)
  can.cyl(0, 0.201, 0, 0.251, 0.026, brass, 1, 0.25, false)
  for (let j = 0; j < 12; j++) {
    const p = (n: number) =>
      new V(
        0.235 * Math.cos((pi * n) / 12),
        0.198 + 0.235 * Math.sin((pi * n) / 12),
        0,
      )
    can.rod(p(j), p(j + 1), 0.01, j > 3 && j < 8 ? wood : iron)
  }
  const pail = can.build('collection pail', m)
  pail.position.set(-1.16, 0.234, rear - 0.78)
  const horizon = sky.build('horizon', m)
  const nodes = [pail, landscape, round, hatch, ...logs, ...forest, horizon]
  const weather = forest.pop()!
  const counts = forest.map((node) => node.getTotalIndices())
  // Only lakeside trees are visible through a closed sauna.
  function visibility(
    yardVisible: boolean,
    windowVisible: boolean,
    precipitation: boolean,
  ) {
    const visible = yardVisible || windowVisible
    for (const node of [landscape, horizon]) node.isVisible = visible
    for (const node of [pail, round, hatch, ...logs])
      node.isVisible = yardVisible
    weather.isVisible = visible && precipitation
    weather.subMeshes[0].indexCount = [1850, 4400, 7400][c.outsideQuality] * 6
    forest.forEach((node, i) => {
      node.isVisible = i === 0 ? visible : yardVisible
      if (i)
        node.subMeshes[0].indexCount =
          Math.floor((counts[i] * [0.39, 0.75, 1][c.outsideQuality]) / 3) * 3
    })
  }
  return {
    round,
    hatch,
    logs,
    pail,
    visibility,
    dispose: () => nodes.forEach((node) => node.dispose()),
  }
}

function trees(c: Config, m: Material) {
  const { w } = dimensions(c),
    land = yard(c.level)
  const nodes = []
  // Split tree clusters so Babylon can cull what is behind the camera.
  for (let sector = 0; sector < 5; sector++) {
    const g = new Batch(),
      rand = g.rnd
    g.seed = land.seed + sector * 571
    function pine(x: number, z: number, h: number, r: number, detail = false) {
      const y0 = ground(land, x, z) - 0.13
      g.rod(
        new V(x, y0, z),
        new V(x, y0 + h, z),
        r * 0.082,
        S.Trunk,
        1,
        0.008,
        8,
      )
      const layers = detail ? 29 : 19,
        tips = detail ? 8 : 5
      for (let j = 0; j < layers; j++) {
        const y = h * (0.1 + (j * 0.91) / layers),
          rad = (1 - y / h) * r * 1.65
        for (let i = 0; i < 7; i++) {
          const a = (i * 2 * pi) / 7 + rand() * 0.8,
            dir = new V(Math.cos(a), 0, Math.sin(a)),
            side = new V(-dir.z, 0, dir.x)
          const length = (0.59 + 0.54 * rand()) * rad,
            slope = 0.29 + rand() * 0.44
          const base = new V(x, y + y0, z)
          for (let f = 0; f < tips; f++) {
            const u = f / tips,
              p = base.add(dir.scale(length * u))
            p.y -= slope * length * (u - u * u * 0.43)
            const end = p.add(
              dir.scale((length * (1.34 + rand() * 0.5)) / tips),
            )
            end.y -= 0.036 + rand() * 0.064
            const width = (0.24 + rand() * 0.23) * length * (1 - u * 0.77)
            for (const k of [-1, 1]) {
              const left = end.add(side.scale(k * width))
              left.y -= width * 0.62
              const norm = V.Cross(end.subtract(p), left.subtract(p))
                .normalize()
                .scale(-k)
              const start = g.vertices,
                shade = 0.61 + 0.37 * rand()
              g.vertex(p, norm, 0, 0, S.Pine, shade, u)
              g.vertex(end, norm, 1, 0, S.Pine, shade, u)
              g.vertex(left, norm, 1, 1, S.Pine, shade, u)
              g.idx.push(start, start + 1, start + 2)
            }
          }
        }
      }
    }
    if (sector === 0) {
      pine(-w - 1.11, 3.57, 5.75, 1.03, true)
      pine(w - 0.98, 3.54, 4.35, 0.84, true)
      pine(w + 0.62, 3.56, 5.83, 1.04, true)
      for (let i = 0; i < 7; i++)
        for (const a of [-1, 1]) {
          const x = a * (w + 2.55 + i * 2.35)
          if (Math.abs(x - channel(land, 3.52)) > 2)
            pine(x, 3.5 + rand() * 0.31, 3 + rand() * 5, 1.32)
        }
    } else {
      for (let j = 0; j < 24; j++) {
        const side = sector % 2 ? 1 : -1,
          back = sector > 2
        const x = back ? side * rand() * 15 : side * (10.78 + rand() * 7)
        const z = back ? -13 - rand() * 7 : 3 - rand() * 17
        pine(x, z, 3 + rand() * 10, 1.1 + rand() * 1.23)
      }
    }
    nodes.push(g.build('spruce grove', m))
  }
  const flakes = new Batch()
  for (let i = 0; i < 7400; i++) {
    const start = flakes.vertices,
      seed = flakes.rnd() * 33,
      p = new V(
        flakes.rnd() * 26 - 13,
        flakes.rnd() * 9,
        flakes.rnd() * 26 - 15,
      )
    for (const [u, v] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ])
      flakes.vertex(p, V.Up(), u, v, S.Snow, seed)
    flakes.quad(start, 2)
  }
  nodes.push(flakes.build('precipitation', m))
  return nodes
}
