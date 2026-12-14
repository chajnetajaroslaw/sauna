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

/** Build an authentic sculpted ribeye steak slab with organic contour, fat cap, and bite notch. */
function buildSteakBatch(meal: Meal) {
  const g = new Batch()
  const fraction = meal.bites / portions.steak
  const tender = meal.cuts / 3
  const length = 0.245 * (1 + 0.08 * tender)
  const halfW = 0.088 * (1 + 0.07 * tender)
  const halfH = 0.02 * (1 - 0.13 * tender)
  const rings = Math.max(8, Math.round(28 * fraction))
  const segs = 28

  for (let i = 0; i <= rings; i++) {
    const t = (i / rings) * fraction // 0..fraction along full steak
    // Organic ribeye silhouette: plump eye lobe (t~0.25..0.65) + gently tapered tail cap
    const lobe =
      Math.pow(Math.max(0, Math.sin(pi * t)), 0.44) *
      (0.84 + 0.22 * Math.sin(t * pi * 1.65) + 0.08 * Math.cos(t * pi * 3.8))
    const spineZ =
      0.014 * Math.sin(t * pi * 1.4 - 0.3) - 0.008 * Math.cos(t * pi * 2.2)
    const cut = !i && fraction < 1
    const wScale = cut ? Math.max(0.55, lobe) : Math.max(0.08, lobe)
    const hScale = cut
      ? 0.92
      : Math.pow(Math.max(0.05, Math.sin(pi * t)), 0.22) *
        (0.95 + 0.08 * Math.sin(t * 11))

    for (let j = 0; j <= segs; j++) {
      const a = (2 * pi * j) / segs
      const cy = Math.cos(a) // +1 top, -1 bottom
      const sz = Math.sin(a) // +1 back rim, -1 front rim
      // Rounded thick slab cross-section (squircle profile so steak has flat searing faces + plump edges!)
      const slabY = Math.sign(cy) * Math.pow(Math.abs(cy), 0.38)
      const slabZ = Math.sign(sz) * Math.pow(Math.abs(sz), 0.78)
      // Asymmetric ribeye fat-cap bulge on one side
      const asym = sz > 0 ? 1.08 + 0.1 * Math.sin(t * pi * 2) : 0.92
      const biteNotch = cut
        ? 0.015 * (1 - sz * sz) + 0.004 * Math.sin(14 * sz)
        : 0
      const dimple =
        tender > 0 && Math.abs(cy) > 0.7
          ? -0.0014 * tender * Math.sin(t * 28) * Math.cos(sz * 11)
          : 0
      const x = length * (0.5 - fraction + t) + biteNotch
      const y = halfH * hScale * slabY + dimple
      const z = spineZ + halfW * wScale * slabZ * asym
      const n = new V(
        i === 0 ? -0.9 : i === rings ? 0.9 : -0.14 * Math.cos(t * pi),
        Math.sign(cy) * Math.pow(Math.abs(cy), 0.55),
        sz * 0.55,
      ).normalize()
      // Encode radial edge proximity in UV so shader can paint realistic creamy outer fat cap!
      g.vertex(new V(x, y, z), n, x, z, S.Meat, 0, 1, cy)
      if (i && j) g.quad((i - 1) * (segs + 1) + j - 1, segs + 1)
    }
  }
  for (const start of [0, rings * (segs + 1)]) {
    const center = g.vertices
    const x = g.pos[3 * start]
    const zAvg = g.pos[3 * start + 2]
    g.vertex(
      new V(x, 0, zAvg),
      new V(start ? 1 : -1, 0, 0),
      x,
      zAvg,
      S.Meat,
      0,
      1,
      0,
    )
    for (let i = 0; i < segs; i++) g.idx.push(center, start + i, start + i + 1)
  }
  return g
}

/** Build a plump curved Polish kiełbasa with pinched casing ends & realistic swelling. */
function buildSausageBatch(meal: Meal) {
  const g = new Batch()
  const fraction = meal.bites / portions.sausage
  const length = 0.295
  const rings = Math.max(8, Math.round(32 * fraction))
  const segs = 24
  const avgHeat = (meal.heat[0] + meal.heat[1]) * 0.5
  const plump = 1 + 0.08 * Math.min(1.2, avgHeat)

  for (let i = 0; i <= rings; i++) {
    const t = (i / rings) * fraction
    // Plump casing with pinched tied-off ends at t~0 and t~1!
    const endCap = Math.pow(Math.max(0, Math.sin(pi * t)), 0.16)
    const pinch =
      t < 0.05 || t > 0.95 ? 0.35 + 0.65 * Math.sin(pi * Math.min(t, 1 - t) / 0.05) : 1
    const cut = !i && fraction < 1
    const k = cut ? 0.92 : Math.max(0.09, endCap * pinch)
    const curveZ = 0.048 * Math.sin(pi * t)
    const rad = 0.0265 * plump

    for (let j = 0; j <= segs; j++) {
      const a = (2 * pi * j) / segs
      const cy = Math.cos(a)
      const sz = Math.sin(a)
      const bite = cut ? 0.011 * (1 - sz * sz) + 0.003 * Math.sin(10 * sz) : 0
      const x = length * (0.5 - fraction + t) + bite
      const y = rad * k * cy
      const z = curveZ + rad * k * sz
      const n = new V(
        i === 0 ? -1 : i === rings ? 1 : -0.16 * Math.cos(t * pi),
        cy,
        sz,
      ).normalize()
      g.vertex(new V(x, y, z), n, x, z, S.Meat, 0, 0, cy)
      if (i && j) g.quad((i - 1) * (segs + 1) + j - 1, segs + 1)
    }
  }
  for (const start of [0, rings * (segs + 1)]) {
    const center = g.vertices
    const x = g.pos[3 * start]
    const zc = g.pos[3 * start + 2]
    g.vertex(
      new V(x, 0, zc),
      new V(start ? 1 : -1, 0, 0),
      x,
      zc,
      S.Meat,
      0,
      0,
      0,
    )
    for (let i = 0; i < segs; i++) g.idx.push(center, start + i, start + i + 1)
  }
  return g
}

// Longitudinal sections keep the cut end in the fist as the free end is eaten.
export function serving(meal: Meal, m: Material) {
  const steak = meal.kind === 'steak'
  const g = steak ? buildSteakBatch(meal) : buildSausageBatch(meal)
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

  // Chef knife for scoring sausages
  const tool = new Batch()
  tool.box(0, 0, 0, 0.006, 0.081, 0.244, S.Steel, 3)
  tool.box(0, -0.041, 0, 0.003, 0.008, 0.244, S.Fabric)
  tool.box(0, 0.024, 0.189, 0.026, 0.039, 0.156, S.Wood, 0.88)
  for (const z of [0.147, 0.184, 0.221])
    tool.rod(new V(-0.014, 0.023, z), new V(0.014, 0.023, z), 0.004, S.Brass)
  const knife = tool.build('prep knife', m)
  knife.setEnabled(false)

  // Wooden meat tenderizer mallet for steak!
  const mb = new Batch()
  // Turned wooden handle
  mb.rod(new V(0, 0, 0.02), new V(0, 0, 0.24), 0.014, S.Wood, 1.05, 0.017, 14)
  mb.cyl(0, 0, 0.036, 0.016, 0.016, S.Brass, 1.2)
  // Chunky wooden/steel mallet head with textured tenderizing waffle faces
  mb.box(0, 0, 0, 0.056, 0.095, 0.056, S.Wood, 1.18, 0.008)
  mb.box(0, -0.05, 0, 0.054, 0.012, 0.054, S.Steel, 1.9, 0.002)
  for (let ix = -2; ix <= 2; ix++)
    for (let iz = -2; iz <= 2; iz++)
      mb.box(
        ix * 0.01,
        -0.058,
        iz * 0.01,
        0.005,
        0.006,
        0.005,
        S.Steel,
        2.2,
        0.001,
      )
  const mallet = mb.build('prep mallet', m)
  mallet.setEnabled(false)

  // Seasoning salt & cracked pepper burst specks that scatter over the steak on tenderize hits!
  const spices = Array.from({ length: 14 }, (_, idx) => {
    const sb = new Batch()
    const isSalt = idx % 2 === 0
    sb.box(
      0,
      0,
      0,
      isSalt ? 0.0055 : 0.0045,
      isSalt ? 0.0055 : 0.0045,
      isSalt ? 0.0055 : 0.0045,
      isSalt ? S.Fabric : S.Black,
      isSalt ? 1.35 : 1,
      0.001,
    )
    const mesh = sb.build('season speck ' + idx, m)
    mesh.setEnabled(false)
    return mesh
  })

  function prepare(prep?: Prep) {
    const isSteak = prep?.mode === 'tenderize'
    knife.setEnabled(!!prep && !isSteak)
    mallet.setEnabled(!!prep && isSteak)
    let showSpices = false
    for (const { meal, mesh, sear } of stock) {
      const p = board(land, meal.kind)
      mesh.position.copyFrom(p)
      mesh.rotation.setAll(0)
      mesh.scaling.setAll(1)
      const active = prep?.meal.kind === meal.kind
      meal.cuts = active ? prep.meal.cuts : 0
      sear()
      if (!active || !prep) continue

      const f = Math.min(1, prep.stroke / 0.34)
      const hit = Math.sin(pi * f)
      const tender = prep.meal.cuts / 3

      if (isSteak) {
        // Elastic mallet squash & flatten physics!
        const poundSquash = !prep.missed && f < 1 ? hit : 0
        const wobble =
          !prep.missed && prep.impact > 0
            ? prep.impact * Math.sin(prep.impact * 16) * 0.12
            : 0
        const jump = prep.missed ? hit : 0
        mesh.position.y += jump * 0.16 - poundSquash * 0.005
        mesh.position.x += jump * prep.missDir * 0.05
        mesh.rotation.x = prep.missed ? 2 * pi * f : 0
        mesh.rotation.z = jump * 0.42 * prep.missDir + wobble * 0.35
        const flatX = 1 + 0.075 * tender + 0.16 * poundSquash + wobble
        const flatY = Math.max(
          0.45,
          1 - 0.11 * tender - 0.34 * poundSquash - wobble * 1.4,
        )
        const flatZ = 1 + 0.065 * tender + 0.14 * poundSquash + wobble
        mesh.scaling.set(flatX, flatY, flatZ)

        // Mallet hovers and swings down powerfully onto the strike target!
        const lift = 0.21 - 0.155 * hit
        mallet.position
          .copyFrom(p)
          .addInPlaceFromFloats((prep.aim - 0.5) * 0.22, lift, 0.01)
        mallet.rotation.set(-0.28 + 0.52 * hit, 0.18, 0.08 * (1 - hit))

        // Show falling coarse salt & pepper shower right after a good mallet strike!
        if (!prep.missed && prep.stroke < 0.42 && prep.meal.cuts > 0) {
          showSpices = true
          const sf = prep.stroke / 0.42
          spices.forEach((sp, i) => {
            sp.setEnabled(true)
            const ang = i * 2.399 + prep.meal.cuts * 1.7
            const rad = (0.02 + 0.075 * ((i % 5) / 4)) * (0.35 + sf * 0.75)
            const h = Math.max(0.018, 0.14 * (1 - sf) + 0.06 * Math.sin(pi * sf))
            sp.position.set(
              p.x + (prep.aim - 0.5) * 0.18 + Math.cos(ang) * rad,
              p.y + h,
              p.z + Math.sin(ang) * rad * 0.7,
            )
            sp.rotation.set(sf * 8 + i, sf * 6, i)
          })
        }
      } else {
        // Sausage scoring knife minigame with bouncy rebound physics!
        const slicePress = !prep.missed && f < 1 ? hit : 0
        const jump = prep.missed ? hit : 0
        const recoil =
          !prep.missed && prep.impact > 0
            ? prep.impact * Math.sin(prep.impact * 18) * 0.09
            : 0
        mesh.position.y += jump * 0.195
        mesh.position.x += jump * prep.missDir * 0.04
        mesh.rotation.x = prep.missed ? 2 * pi * f : 0
        mesh.rotation.z = jump * 0.52 * prep.missDir + recoil * 0.3
        mesh.scaling.set(
          1 + 0.06 * slicePress + recoil * 0.5,
          1 - 0.28 * slicePress - recoil,
          1 + 0.08 * slicePress + recoil * 0.5,
        )
        knife.position
          .copyFrom(p)
          .addInPlaceFromFloats((prep.aim - 0.5) * 0.28, 0.174 - 0.133 * hit, 0)
        knife.rotation.set(0, -0.34, 0.18 * (1 - hit))
      }
    }
    if (!showSpices) spices.forEach((sp) => sp.setEnabled(false))
  }
  return {
    prepare,
    dispose() {
      knife.dispose()
      mallet.dispose()
      spices.forEach((sp) => sp.dispose())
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
    sizzlePhase: number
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
      sizzlePhase: Math.random() * 10,
    }
  }
  function update(
    c: Config,
    slots: (Meal | null)[],
    dt: number,
    landed: () => void,
    powerAt?: (index: number) => number,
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
      piece.sizzlePhase += dt * 16
      const dest = grate(c, index)
      mesh.position.copyFrom(dest)
      mesh.rotation.set(meal.down * pi, 0, 0)
      mesh.scaling.setAll(1)
      if (meal.flight > 0) {
        piece.airborne = true
        const elapsed = flipTime - meal.flight
        const f = elapsed / flipTime
        if (piece.start) mesh.position.copyFrom(V.Lerp(piece.start, dest, f))
        // Juicy skillet-toss parabola with crisp flip rotation!
        mesh.position.y += 5.45 * elapsed * meal.flight
        mesh.rotation.x += pi * f * (meal.flipping ? 1 : 2)
        mesh.rotation.z = 0.22 * Math.sin(2 * pi * f)
        mesh.rotation.y = meal.flipping ? 0.24 * Math.sin(pi * f) : 0
      } else {
        if (piece.airborne) {
          piece.start = undefined
          piece.airborne = false
          piece.bounce = 1
          landed()
        }
        piece.bounce *= Math.exp(-dt * 8.5)
        const squash =
          piece.bounce *
          Math.cos((24 * Math.log(Math.max(0.001, piece.bounce))) / 8.5)
        const hot = powerAt ? powerAt(index) : 0
        const microSizzle =
          hot > 0.15 ? 0.0014 * Math.min(1, hot) * Math.sin(piece.sizzlePhase) : 0
        mesh.scaling.set(
          1 + squash * 0.11,
          1 - squash * 0.31,
          1 + squash * 0.14,
        )
        mesh.position.y -= 0.012 * squash - Math.abs(microSizzle)
        mesh.rotation.z = microSizzle * 6
      }
    })
  }
  return { clear, place, update }
}
