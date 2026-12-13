import { towel } from './towel'
import { kitchen } from './barbecue'
import { Batch, Surface as S, V, pi } from './geometry'
import { dimensions, type Config } from './model'
import type { yard } from './levels'
import type { Material } from '@babylonjs/core/Materials/material'

export const names = {
  fan: 'Hand fan',
  towel: 'Towel',
  whisk: 'Birch whisk',
  hat: 'Sauna hat',
  beer: 'Beer',
  cigarette: 'Cigarette',
  axe: 'Splitting axe',
}
export type Item = keyof typeof names
function shape(item: Item) {
  const g = new Batch(),
    box = g.box.bind(g),
    rod = g.rod.bind(g),
    cyl = g.cyl.bind(g)
  const cloth = S.Fabric,
    wood = S.Wood
  switch (item) {
    case 'fan':
      for (let j = -10; j <= 10; j++) {
        const a = j * 0.104
        const point = (u: number) =>
          new V(Math.sin(a) * u, Math.cos(a) * u, 0.014 * (j % 2))
        rod(V.Zero(), point(0.345), 0.005, wood, 1.3, 0.003, 6)
        const start = g.vertices
        for (const r of [0.119, 0.34])
          for (const offset of [-0.054, 0.054]) {
            const p = new V(
              Math.sin(a + offset) * r,
              Math.cos(a + offset) * r,
              offset < 0 ? 0.008 : 0,
            )
            g.vertex(
              p,
              new V(0, 0.1, -1),
              offset,
              r,
              S.Fabric,
              j % 2 ? 0.84 : 1,
            )
          }
        g.quad(start, 2)
      }
      cyl(0, -0.013, 0, 0.019, 0.15, wood)
      g.oval(0, 0.042, -0.021, 0.014, 0.014, 0.011, S.Brass)
      break
    case 'whisk':
      for (let j = 0; j < 29; j++) {
        const t = new V(
          (g.rnd() - 0.5) * 0.24,
          0.265 + g.rnd() * 0.22,
          (g.rnd() - 0.5) * 0.147,
        )
        rod(new V(0, -0.064, 0), t, 0.005, wood, 0.82, 0.002, 5)
        for (let i = 0; i < 6; i++) {
          const p = t.scale(0.53 + i * 0.092)
          g.oval(
            p.x + (i % 2 ? 0.023 : -0.023),
            p.y,
            p.z,
            0.033,
            0.059,
            0.014,
            S.Leaf,
            0.74 + g.rnd() * 0.82,
            0.23,
            i % 2 ? -0.74 : 0.74,
            j,
            6,
          )
        }
      }
      for (let i = 0; i < 4; i++)
        cyl(0, 0.011 * i, 0, 0.025, 0.009, S.Fabric, 0.61)
      break
    case 'hat':
      cyl(0, 0.097, 0, 0.173, 0.19, cloth, 1, 0.082)
      g.oval(0, 0.193, 0, 0.084, 0.03, 0.084, cloth)
      cyl(0, 0.025, 0, 0.175, 0.038, cloth, 0.52)
      cyl(0, 0.229, 0, 0.011, 0.049, cloth)
      break
    case 'beer':
      cyl(0, 0, 0, 0.041, 0.19, S.Tint)
      cyl(0, 0.114, 0, 0.041, 0.046, S.Tint, 1, 0.017)
      cyl(0, 0.166, 0, 0.017, 0.065, S.Tint)
      g.paint(0, [0.48, 0.21, 0.045])
      cyl(0, 0.2, 0, 0.019, 0.009, S.Tint)
      g.paint(0, [0.47, 0.22, 0.061])
      cyl(0, 0.205, 0, 0.014, 0.002, S.Steel, 0.25)
      cyl(0, 0, 0, 0.0415, 0.081, cloth)
      for (const y of [-0.034, 0.034]) cyl(0, y, 0, 0.042, 0.006, S.Brass)
      g.oval(0, 0, -0.041, 0.019, 0.023, 0.003, S.Leaf)
      break
    case 'cigarette':
      rod(new V(0, 0, -0.041), new V(0, 0, 0), 0.005, S.Brass)
      rod(V.Zero(), new V(0, 0, 0.086), 0.005, cloth)
      rod(new V(0, 0, 0.086), new V(0, 0, 0.091), 0.005, S.Ember)
      break
    case 'axe':
      rod(
        new V(0, -0.13, 0),
        new V(0, 0.49, 0.06),
        0.021,
        wood,
        1.23,
        0.026,
        10,
      )
      box(0, 0.451, 0.078, 0.073, 0.102, 0.164, S.Steel, 1.52)
      box(0, 0.454, 0.18, 0.041, 0.144, 0.069, S.Slate, 1.43)
      box(0, 0.454, 0.218, 0.012, 0.144, 0.014, S.Brass)
  }
  return g
}
export function equipment(
  c: Config,
  m: Material,
  land: ReturnType<typeof yard>,
) {
  const { w, rear } = dimensions(c),
    { table, stump } = land
  const homes: Record<Item, V> = {
    axe: new V(stump.x + 0.35, 0.24, stump.z + 0.18),
    beer: new V(table.x - 0.4, 0.97, table.z),
    cigarette: new V(table.x + 0.075, 0.903, table.z),
    fan: new V(-w + 0.16, 1.53, rear + 1.12),
    whisk: new V(-w + 0.14, 1.54, rear + 1.95),
    hat: new V(-w + 0.21, 1.53, rear + 2.55),
    towel: new V(-w + 0.4, 0.93, 0.14),
  }
  const grill = kitchen(c, land, m)
  const rack = new Batch()
  rack.box(-w + 0.075, 1.53, rear + 1.81, 0.085, 0.106, 1.93, S.Wood)
  for (const name of ['fan', 'hat', 'whisk'] as const) {
    const p = homes[name]
    rack.rod(
      new V(-w + 0.09, p.y, p.z),
      new V(-w + 0.253, p.y, p.z),
      0.016,
      S.Brass,
    )
  }
  rack.box(table.x + 0.075, 0.888, table.z, 0.104, 0.03, 0.14, S.Fabric)
  rack.box(
    table.x + 0.075,
    0.889,
    table.z + 0.046,
    0.105,
    0.032,
    0.039,
    S.Brass,
  )
  const mounts = rack.build('pegs and pack', m)
  const cloth = c.towels ? towel(m) : undefined
  const items = (Object.keys(homes) as Item[])
    .filter((key) => key !== 'towel' || c.towels)
    .map((key) => {
      const mesh = key === 'towel' ? cloth!.mesh : shape(key).build(key, m)
      const home = homes[key]
      mesh.position.copyFrom(home)
      const rotation = new V(
        key === 'axe' ? 0.41 : 0,
        ['whisk', 'fan'].includes(key) ? pi / 2 : 0,
        key === 'axe' ? 0.73 : 0,
      )
      mesh.rotation.copyFrom(rotation)
      if (key === 'towel') mesh.setEnabled(false)
      return { key, home, mesh, rotation }
    })
  const lid = new Batch()
  lid.cyl(0, 0, 0, 0.021, 0.012, S.Brass, 1.5)
  for (let i = 0; i < 18; i++)
    lid.cyl(
      0.021 * Math.sin((i * pi) / 9),
      -0.002,
      0.021 * Math.cos((i * pi) / 9),
      0.002,
      0.01,
      S.Brass,
      1,
      0.002,
      true,
      5,
    )
  const cap = lid.build('crown cap', m)
  const beer = items.find((i) => i.key === 'beer')!.mesh
  cap.parent = beer
  cap.position.y = 0.21
  const brew = new Batch()
  brew.cyl(0, 0.09, 0, 0.0413, 0.18, S.Tint)
  brew.paint(0, [0.886, 0.361, 0.038])
  const liquid = brew.build('amber lager', m)
  liquid.position.y = -0.093
  liquid.parent = beer
  const bubbles = new Batch()
  bubbles.cyl(0, 0, 0, 0.0416, 0.008, S.Fabric)
  for (let i = 0; i < 46; i++)
    bubbles.oval(
      0.04 * Math.sin(i),
      bubbles.rnd() * 0.008,
      0.04 * Math.cos(i),
      0.003,
      0.004,
      0.003,
      S.Fabric,
      1,
      0,
      0,
      0,
      6,
    )
  const foam = bubbles.build('foam', m)
  foam.parent = beer
  const pad = new Batch()
  pad.box(0, 0, 0, 0.517, 0.021, 0.372, S.Fabric)
  for (const i of [-1, 1])
    for (const j of [0, 0.03])
      pad.box((0.211 + j) * i, 0.011, 0, 0.013, 0.003, 0.369, S.Fabric, 0.53, 0)
  const mat = pad.build('bench towel', m)
  mat.setEnabled(false)
  return {
    mat,
    prepare: grill.prepare,
    cloth,
    cap,
    liquid,
    foam,
    items,
    dispose() {
      items.forEach((item) => item.mesh.dispose())
      mat.dispose()
      grill.dispose()
      mounts.dispose()
    },
  }
}
