import { towel } from './towel'
import { kitchen } from './barbecue'
import { CigaretteVisual } from './cigarette'
import { addCigPack } from './cigpacks'
import { buildBeerBottle } from './beers'
import { Batch, Surface as S, V, pi } from './geometry'
import { dimensions, MAX_BEERS, MAX_BENCH_TOWELS, type Config } from './model'
import type { yard } from './levels'
import type { Material } from '@babylonjs/core/Materials/material'

export const names = {
  fan: 'Hand fan',
  towel: 'Towel',
  whisk: 'Birch whisk',
  hat: 'Sauna hat',
  beer: 'Beer',
  cigarette: 'Cigarette',
  matches: 'Matches',
  axe: 'Splitting axe',
  extinguisher: 'Fire extinguisher',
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
      break
    case 'cigarette':
      break
    case 'matches':
      // Classic Nordic sauna matchbox: red-amber sleeve, dark striker strip, inner birch tray & tipped matches
      {
        const s0 = g.vertices
        g.box(0, 0, 0, 0.056, 0.017, 0.038, S.Tint, 1, 0.002)
        g.paint(s0, [0.76, 0.21, 0.11])
        // Creamy Nordic label panel on top of matchbox
        g.box(0, 0.0089, 0, 0.044, 0.0012, 0.027, S.Fabric, 0.94, 0.0005)
        g.box(0, 0.0097, 0, 0.014, 0.001, 0.014, S.Brass, 1.15, 0.0005)
        // Dark phosphorus striker strips on both long sides
        for (const side of [-1, 1])
          g.box(0, 0, side * 0.0193, 0.052, 0.013, 0.0015, S.Black, 1, 0.0004)
        // Partially slid-out inner birch tray peeking out
        g.box(0.012, 0, 0, 0.05, 0.014, 0.033, S.Wood, 1.32, 0.001)
        // Little wooden matchsticks with crimson striker heads inside the open end
        for (let i = -2; i <= 2; i++) {
          const z = i * 0.0055
          g.rod(
            new V(0.014, 0.002, z),
            new V(0.035 + (i % 2 ? 0.003 : 0), 0.0025, z),
            0.0014,
            S.Wood,
            1.45,
            0.0014,
            6,
          )
          const h0 = g.vertices
          g.oval(
            0.036 + (i % 2 ? 0.003 : 0),
            0.0025,
            z,
            0.0028,
            0.0022,
            0.0022,
            S.Tint,
            1,
            0,
            0,
            0,
            6,
          )
          g.paint(h0, [0.85, 0.15, 0.09])
        }
      }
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
      break
    case 'extinguisher': {
      // Classic red pressurized fire extinguisher with brass valve, gauge, squeeze lever & nozzle hose.
      const red = [0.82, 0.105, 0.085] as const
      const c0 = g.vertices
      cyl(0, -0.04, 0, 0.074, 0.36, S.Tint, 1, 0.074, true)
      g.oval(0, 0.14, 0, 0.074, 0.048, 0.074, S.Tint, 1, 0, 0, 0, 14)
      g.paint(c0, red)
      // Black rubber base ring & top collar
      cyl(0, -0.222, 0, 0.077, 0.022, S.Black, 1, 0.076, true)
      // White safety label band around front of cylinder
      cyl(0, -0.02, 0, 0.0755, 0.125, S.Fabric, 0.94, 0.0755, false)
      box(0, 0.015, 0.074, 0.064, 0.022, 0.005, S.Black, 1, 0.001)
      // Brass valve neck & pressure gauge
      cyl(0, 0.205, 0, 0.022, 0.056, S.Brass, 1.15, 0.02, true)
      cyl(0, 0.212, 0.027, 0.014, 0.01, S.Brass, 1.2)
      g.oval(0, 0.212, 0.032, 0.011, 0.011, 0.004, S.Fabric, 0.96, 0, 0, 0, 10)
      // Carrying grip (back) and upper squeeze trigger lever
      rod(new V(0, 0.212, -0.014), new V(0, 0.194, -0.102), 0.01, S.Black, 1, 0.009, 6)
      rod(new V(0, 0.228, -0.012), new V(0, 0.252, -0.108), 0.009, S.Black, 1, 0.008, 6)
      // Brass safety pin ring
      g.oval(0.024, 0.222, -0.018, 0.012, 0.012, 0.003, S.Brass, 1.2, 0, 0, 0, 8)
      // Flexible black hose looping forward to flared discharge horn
      rod(new V(0, 0.21, 0.016), new V(0.044, 0.185, 0.078), 0.011, S.Black, 1, 0.01, 7)
      rod(new V(0.044, 0.185, 0.078), new V(0.042, 0.08, 0.125), 0.01, S.Black, 1, 0.011, 7)
      rod(new V(0.042, 0.08, 0.125), new V(0.024, 0.055, 0.225), 0.012, S.Black, 1, 0.026, 10)
      break
    }
  }
  return g
}
export function equipment(
  c: Config,
  m: Material,
  land: ReturnType<typeof yard>,
) {
  const { w, rear, door } = dimensions(c),
    { table, stump } = land
  const cigX = table.x + 0.075,
    cigZ = table.z - 0.165
  // Front wooden ledge of the indoor log rack (y = 0.872), completely clear of the oil tray.
  const matchIndoor = new V(w - 0.445, 0.881, rear + 0.74)
  const cigIndoor = c.saunaCigarettes
    ? new V(w - 0.454, 0.887, rear + 0.4)
    : undefined
  const beerIndoor = c.saunaBeer
    ? new V(w - 0.445, 0.967, rear + 0.585)
    : undefined
  const matchOutdoor = new V(table.x + 0.24, 0.884, table.z - 0.16)
  // Mounted on the rear cabin wall right beside the door, always clear of door swing and log rack.
  const extX = Math.min(door + 0.78, (door + w) * 0.5)
  const homes: Record<Item, V> = {
    axe: new V(stump.x + 0.35, 0.24, stump.z + 0.18),
    beer: new V(table.x - 0.36, 0.97, table.z - 0.07),
    cigarette: new V(cigX - 0.064, 0.878, cigZ - 0.01),
    matches: matchOutdoor,
    fan: new V(-w + 0.16, 1.53, rear + 1.12),
    whisk: new V(-w + 0.14, 1.54, rear + 1.95),
    hat: new V(-w + 0.21, 1.53, rear + 2.55),
    towel: new V(-w + 0.4, 0.93, 0.14),
    extinguisher: new V(extX, 0.82, rear + 0.155),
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
  // Dark steel wall bracket for the fire extinguisher beside the cabin door
  {
    const ep = homes.extinguisher
    rack.box(ep.x, ep.y - 0.02, rear + 0.042, 0.11, 0.34, 0.022, S.Steel, 1.35, 0.003)
    rack.box(ep.x, ep.y - 0.23, rear + 0.125, 0.13, 0.018, 0.16, S.Steel, 1.3, 0.002)
    rack.box(ep.x, ep.y + 0.06, rear + 0.105, 0.165, 0.024, 0.022, S.Black, 1, 0.002)
  }
  if (!c.peaceful) addCigPack(rack, cigX, 0.888, cigZ, pi)
  if (cigIndoor) addCigPack(rack, cigIndoor.x, cigIndoor.y, cigIndoor.z, pi * 0.48)
  const mounts = rack.build('pegs and pack', m)
  const indoorMatches = shape('matches').build('indoor matches', m)
  indoorMatches.position.copyFrom(matchIndoor)
  indoorMatches.rotation.set(0, -0.22, 0)
  const cloth = c.towels ? towel(m) : undefined
  const cig = new CigaretteVisual('cigarette', m)
  const bottle = buildBeerBottle(m, c.beerBrand, 'held beer', -1)
  const leftBeerBottle = buildBeerBottle(m, c.beerBrand, 'left beer', -1)
  leftBeerBottle.mesh.setEnabled(false)
  const tableBeer = buildBeerBottle(m, c.beerBrand, 'table beer', 1)
  tableBeer.mesh.setEnabled(!c.peaceful)
  tableBeer.mesh.position.copyFrom(homes.beer)
  tableBeer.mesh.rotation.set(0, pi, 0)
  const indoorBeer = beerIndoor
    ? buildBeerBottle(m, c.beerBrand, 'indoor beer', 1)
    : undefined
  if (indoorBeer && beerIndoor) {
    indoorBeer.mesh.position.copyFrom(beerIndoor)
    indoorBeer.mesh.rotation.set(0, pi * 0.58, 0)
  }
  const placedBottles = Array.from({ length: MAX_BEERS }, (_, i) => {
    const b = buildBeerBottle(
      m,
      c.beerBrand,
      i === 0 ? 'beer' : 'beer ' + i,
      1,
    )
    b.mesh.setEnabled(false)
    return b
  })
  const items = (Object.keys(homes) as Item[])
    .filter((key) => key !== 'towel' || c.towels)
    .map((key) => {
      const mesh =
        key === 'towel'
          ? cloth!.mesh
          : key === 'cigarette'
            ? cig.mesh
            : key === 'beer'
              ? bottle.mesh
              : shape(key).build(key, m)
      const home = homes[key]
      mesh.position.copyFrom(home)
      const rotation = new V(
        key === 'axe' ? 0.41 : 0,
        key === 'beer' ? pi : ['whisk', 'fan'].includes(key) ? pi / 2 : 0,
        key === 'axe' ? 0.73 : 0,
      )
      mesh.rotation.copyFrom(rotation)
      if (key === 'towel' || key === 'beer') mesh.setEnabled(false)
      return { key, home, mesh, rotation }
    })
  const { cap, liquid, foam } = bottle
  const pad = new Batch()
  pad.box(0, 0, 0, 0.517, 0.021, 0.372, S.Fabric)
  for (const i of [-1, 1])
    for (const j of [0, 0.03])
      pad.box((0.211 + j) * i, 0.011, 0, 0.013, 0.003, 0.369, S.Fabric, 0.53, 0)
  const mat = pad.build('bench towel', m)
  mat.setEnabled(false)
  const mats = [mat]
  for (let i = 1; i < MAX_BENCH_TOWELS; i++) {
    const clone = mat.clone('bench towel ' + i)
    clone.setEnabled(false)
    mats.push(clone)
  }
  return {
    mat,
    mats,
    prepare: grill.prepare,
    cloth,
    cig,
    bottle,
    leftBeerBottle,
    tableBeer,
    indoorBeer,
    placedBottles,
    cap,
    liquid,
    foam,
    items,
    matchIndoor,
    matchOutdoor,
    cigIndoor,
    beerIndoor,
    indoorMatches,
    dispose() {
      items.forEach((item) => item.mesh.dispose())
      leftBeerBottle.mesh.dispose()
      tableBeer.mesh.dispose()
      indoorBeer?.mesh.dispose()
      placedBottles.forEach((b) => b.mesh.dispose())
      mats.forEach((node) => node.dispose())
      grill.dispose()
      mounts.dispose()
      indoorMatches.dispose()
    },
  }
}
