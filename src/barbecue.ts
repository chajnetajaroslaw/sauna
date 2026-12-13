import { dimensions, type Config } from './model'
import type { Prep } from './cooking'
import type { Material } from '@babylonjs/core/Materials/material'
import { Batch, Surface as S, V, pi } from './geometry'
import { Meal, flipTime, foods, portions, type Food } from './cooking'
import { yard } from './levels'

type Yard = ReturnType<typeof yard>
export function grate(c: Config, i: number) {
  const { sx, sz } = dimensions(c)
  const { stove } = yard(c.level)
  return i === 0
    ? new V(sx - 0.118, 1.226, sz - 0.205)
    : new V(stove.x, 0.99, stove.z + 0.139)
}
export const board = (land: Yard, kind: Food) =>
  new V(
    land.table.x + (kind === 'steak' ? -0.155 : 0.211),
    0.942,
    land.table.z + 0.172,
  )

// Longitudinal sections keep the cut end in the fist as the free end is eaten.
export function serving(meal: Meal, m: Material) {
  const g = new Batch()
  const steak = meal.kind === 'steak'
  const length = steak ? 0.293 : 0.315
  const sections = 30,
    segments = 24
  const fraction = meal.bites / portions[meal.kind]
  const rings = Math.round(sections * fraction)
  for (let i = 0; i <= rings; i++) {
    const t = (i / rings) * fraction
    const radius = Math.pow(Math.max(0, Math.sin(pi * t)), steak ? 0.42 : 0.13)
    for (let j = 0; j <= segments; j++) {
      const a = (2 * pi * j) / segments,
        cy = Math.cos(a),
        sz = Math.sin(a)
      const curve = steak ? 0.016 * Math.sin(7 * t) : 0.043 * Math.sin(pi * t)
      const cut = !i && fraction < 1
      const bite = cut ? 0.013 * (1 - sz * sz) + 0.004 * Math.sin(12 * sz) : 0
      const k = cut ? 0.88 : Math.max(0.06, radius)
      const x = length * (0.5 - fraction + t) + bite
      const y =
        0.029 * k * (steak ? Math.sign(cy) * Math.pow(Math.abs(cy), 0.46) : cy)
      const z =
        curve + k * sz * (steak ? 0.099 + 0.016 * Math.cos(9 * t + sz) : 0.029)
      const n = new V(
        i === 0 ? -1 : i === rings ? 1 : -0.13 * Math.cos(t * pi),
        cy,
        sz * (steak ? 0.37 : 1),
      ).normalize()
      g.vertex(new V(x, y, z), n, x, z, S.Meat, 0, steak ? 1 : 0, cy)
      if (i && j) g.quad((i - 1) * (segments + 1) + j - 1, segments + 1)
    }
  }
  for (const start of [0, rings * (segments + 1)]) {
    const center = g.vertices
    const x = g.pos[3 * start]
    g.vertex(
      new V(x, 0, 0),
      new V(start ? 1 : -1, 0, 0),
      x,
      0,
      S.Meat,
      0,
      steak ? 1 : 0,
      0,
    )
    for (let i = 0; i < segments; i++)
      g.idx.push(center, start + i, start + i + 1)
  }
  const mesh = g.build(meal.kind, m, true)
  const colors = new Float32Array(g.color)
  let last = -1
  function sear() {
    const heat =
      meal.cuts * 100000 +
      Math.floor(meal.heat[0] * 50) * 200 +
      Math.floor(meal.heat[1] * 50)
    if (heat === last) return
    last = heat
    for (let i = 0; i < colors.length; i += 4) {
      const top = Math.min(1, Math.max(0, 0.5 + colors[i + 3] * 1.8))
      colors[i + 2] = (steak ? 1 : 0) + 2 * meal.cuts
      colors[i + 1] = meal.heat[0] * (1 - top) + meal.heat[1] * top
    }
    mesh.updateVerticesData('color', colors)
  }
  sear()
  return { mesh, sear }
}

export function kitchen(c: Config, land: Yard, m: Material) {
  const g = new Batch()
  for (const i of c.saunaGrate ? [0, 1] : [1]) {
    const p = grate(c, i)
    for (let j = -5; j <= 5; j++)
      g.rod(
        p.add(new V(j * 0.036, -0.037, -0.135)),
        p.add(new V(j * 0.036, -0.037, 0.135)),
        0.006,
        S.Steel,
        2,
        0.006,
        8,
      )
    for (const sign of [-1, 1]) {
      g.box(p.x, p.y - 0.044, p.z + sign * 0.12, 0.405, 0.014, 0.016, S.Brass)
      if (i === 0)
        for (const edge of [-1, 1])
          g.box(
            p.x + edge * 0.18,
            p.y - 0.126,
            p.z + sign * 0.12,
            0.017,
            0.174,
            0.017,
            S.Steel,
          )
    }
  }
  g.box(
    land.table.x + 0.025,
    0.892,
    land.table.z + 0.17,
    0.752,
    0.036,
    0.294,
    S.Wood,
    1.55,
  )
  const frame = g.build('board and stove grates', m)
  const stock = foods.map((kind) => {
    const meal = new Meal(kind)
    const piece = serving(meal, m)
    piece.mesh.position.copyFrom(board(land, kind))
    return { ...piece, meal }
  })
  const tool = new Batch()
  tool.box(0, 0, 0, 0.006, 0.081, 0.244, S.Steel, 3)
  tool.box(0, -0.041, 0, 0.003, 0.008, 0.244, S.Fabric)
  tool.box(0, 0.024, 0.189, 0.026, 0.039, 0.156, S.Wood, 0.88)
  for (const z of [0.147, 0.184, 0.221])
    tool.rod(new V(-0.014, 0.023, z), new V(0.014, 0.023, z), 0.004, S.Brass)
  const knife = tool.build('prep knife', m)
  knife.setEnabled(false)
  function prepare(prep?: Prep) {
    knife.setEnabled(!!prep)
    for (const { meal, mesh, sear } of stock) {
      const p = board(land, meal.kind)
      mesh.position.copyFrom(p)
      mesh.rotation.setAll(0)
      mesh.scaling.setAll(1)
      const active = prep?.meal.kind === meal.kind
      meal.cuts = active ? prep.meal.cuts : 0
      sear()
      if (!active) continue
      const f = Math.min(1, prep.stroke / 0.34)
      const hit = Math.sin(pi * f)
      const jump = prep.missed ? hit : 0
      mesh.position.y += jump * 0.187
      mesh.rotation.x = prep.missed ? 2 * pi * f : 0
      mesh.rotation.z = jump * 0.46
      mesh.scaling.y = 1 - 0.32 * hit
      knife.position
        .copyFrom(p)
        .addInPlaceFromFloats((prep.aim - 0.5) * 0.3, 0.174 - 0.133 * hit, 0)
      knife.rotation.set(0, -0.28, 0.17 * (1 - hit))
    }
  }
  return {
    prepare,
    dispose() {
      knife.dispose()
      frame.dispose()
      stock.forEach((o) => o.mesh.dispose())
    },
  }
}
export function cooktop(m: Material) {
  type Piece = {
    meal: Meal
    view: ReturnType<typeof serving>
    start?: V
    airborne: boolean
    bounce: number
  }
  const pieces: (Piece | undefined)[] = []
  function clear() {
    pieces.forEach((p) => p?.view.mesh.dispose())
    pieces.length = 0
  }
  function place(meal: Meal, index: number, start?: V) {
    pieces[index]?.view.mesh.dispose()
    pieces[index] = {
      meal,
      view: serving(meal, m),
      start,
      airborne: true,
      bounce: 0,
    }
  }
  function update(
    c: Config,
    slots: (Meal | null)[],
    dt: number,
    landed: () => void,
  ) {
    slots.forEach((meal, index) => {
      if (!meal) {
        pieces[index]?.view.mesh.dispose()
        pieces[index] = undefined
        return
      }
      if (pieces[index]?.meal !== meal) place(meal, index)
      const piece = pieces[index]!
      const { mesh, sear } = piece.view
      sear()
      const dest = grate(c, index)
      mesh.position.copyFrom(dest)
      mesh.rotation.set(meal.down * pi, 0, 0)
      mesh.scaling.setAll(1)
      if (meal.flight > 0) {
        piece.airborne = true
        const elapsed = flipTime - meal.flight
        const f = elapsed / flipTime
        if (piece.start) mesh.position.copyFrom(V.Lerp(piece.start, dest, f))
        mesh.position.y += 4.905 * elapsed * meal.flight
        mesh.rotation.x += pi * f * (meal.flipping ? 1 : 2)
        mesh.rotation.z = 0.15 * Math.sin(2 * pi * f)
      } else {
        if (piece.airborne) {
          piece.start = undefined
          piece.airborne = false
          piece.bounce = 1
          landed()
        }
        piece.bounce *= Math.exp(-dt * 9)
        const squash =
          piece.bounce *
          Math.cos((23 * Math.log(Math.max(0.001, piece.bounce))) / 9)
        mesh.scaling.set(
          1 + squash * 0.09,
          1 - squash * 0.29,
          1 + squash * 0.13,
        )
        mesh.position.y -= 0.011 * squash
      }
    })
  }
  return { clear, place, update }
}
