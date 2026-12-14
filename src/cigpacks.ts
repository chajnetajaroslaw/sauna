import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import { Matrix } from '@babylonjs/core/Maths/math.vector'
import type { Scene } from '@babylonjs/core/scene'
import { Batch, Surface as S, V } from './geometry'

export type CigaretteBrand = {
  id: string
  name: string
  title: string
  count: string
  subtitle: string
  stamp: string
  sideText: string
  paperBg: string
  accent: string
  sealAccent: string
  ink: string
  titleText: string
  foil: string
  layout: 'hexagon' | 'classic'
}

/**
 * Cigarette brand registry — add or replace an entry here to make another
 * cigarette pack selectable in Settings & Customize with its own artwork.
 */
export const cigaretteBrands: CigaretteBrand[] = [
  {
    id: 'klubowe',
    name: 'Klubowe',
    title: 'Klubowe',
    count: '20',
    subtitle: 'PAPIEROSÓW Z FILTREM',
    stamp: 'CENA ZŁ 9',
    sideText: '20 PAPIEROSÓW Z FILTREM · KLUBOWE',
    paperBg: '#ebe1c3',
    accent: '#d6371c',
    sealAccent: '#cb413d',
    ink: '#24221f',
    titleText: '#ede3c6',
    foil: '#dad7cf',
    layout: 'hexagon',
  },
  {
    id: 'karelia',
    name: 'Karelia',
    title: 'KARELIA',
    count: '20',
    subtitle: 'FILTER CIGARETTES',
    stamp: 'SUOMI',
    sideText: '20 FILTER CIGARETTES · KARELIA',
    paperBg: '#efe7d5',
    accent: '#1d3c5c',
    sealAccent: '#b6893a',
    ink: '#1a2029',
    titleText: '#f4e5bf',
    foil: '#e0d6bc',
    layout: 'classic',
  },
]

export function getCigaretteBrand(index: number): CigaretteBrand {
  return cigaretteBrands[index] ?? cigaretteBrands[0]
}

export function createCigPackTexture(scene: Scene, brandIndex = 0) {
  const tex = new DynamicTexture(
    'cigPackTex',
    { width: 512, height: 512 },
    scene,
    true,
    Texture.TRILINEAR_SAMPLINGMODE,
  )
  tex.wrapU = Texture.CLAMP_ADDRESSMODE
  tex.wrapV = Texture.CLAMP_ADDRESSMODE
  tex.anisotropicFilteringLevel = 4
  paintCigaretteBrand(tex, brandIndex)
  return tex
}

/** Deterministic PRNG for vintage paper fiber speckles. */
function makeRng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

export function paintCigaretteBrand(tex: DynamicTexture, brandIndex: number) {
  const b = getCigaretteBrand(brandIndex)
  const ctx = tex.getContext() as CanvasRenderingContext2D
  const W = 512,
    H = 512
  const FW = 356 // Front & back panel width (u: 0..0.695)
  const SX = 364 // Side panel X start (u: 0.711..1.0)
  const SW = W - SX
  const SH = 420

  // Base warm paper fill across full atlas
  ctx.fillStyle = b.paperBg
  ctx.fillRect(0, 0, W, H)

  // Subtle vintage paper fiber grain
  const rnd = makeRng(brandIndex * 7919 + 1337)
  for (let i = 0; i < 1800; i++) {
    const x = rnd() * W
    const y = rnd() * H
    const sz = 0.8 + rnd() * 1.9
    ctx.fillStyle =
      rnd() > 0.45 ? 'rgba(92,74,44,0.065)' : 'rgba(255,250,238,0.09)'
    ctx.fillRect(x, y, sz, sz)
  }

  // --- 1. FRONT / BACK PANEL (x: 0..356, y: 0..512) ---
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, FW, H)
  ctx.clip()

  // Subtle soft-pack perimeter shading
  const edgeX = ctx.createLinearGradient(0, 0, FW, 0)
  edgeX.addColorStop(0, 'rgba(50,38,20,0.12)')
  edgeX.addColorStop(0.06, 'rgba(50,38,20,0)')
  edgeX.addColorStop(0.94, 'rgba(50,38,20,0)')
  edgeX.addColorStop(1, 'rgba(50,38,20,0.12)')
  ctx.fillStyle = edgeX
  ctx.fillRect(0, 0, FW, H)

  const edgeY = ctx.createLinearGradient(0, 0, 0, H)
  edgeY.addColorStop(0, 'rgba(50,38,20,0.08)')
  edgeY.addColorStop(0.05, 'rgba(50,38,20,0)')
  edgeY.addColorStop(0.94, 'rgba(50,38,20,0)')
  edgeY.addColorStop(1, 'rgba(50,38,20,0.14)')
  ctx.fillStyle = edgeY
  ctx.fillRect(0, 0, FW, H)

  // Top accent band + thin dark rule
  ctx.fillStyle = b.accent
  ctx.fillRect(0, 22, FW, 44)
  ctx.fillStyle = b.ink
  ctx.fillRect(0, 78, FW, 2.5)

  const cx = FW * 0.5

  if (b.layout === 'hexagon') {
    // Classic Klubowe edge-to-edge vermilion hexagon
    ctx.beginPath()
    ctx.moveTo(cx, 134)
    ctx.lineTo(FW, 208)
    ctx.lineTo(FW, 336)
    ctx.lineTo(cx, 434)
    ctx.lineTo(0, 336)
    ctx.lineTo(0, 208)
    ctx.closePath()
    ctx.fillStyle = b.accent
    ctx.fill()

    // Parallel crisp dark chevron lines above & below the hexagon
    ctx.strokeStyle = b.ink
    ctx.lineWidth = 3
    ctx.beginPath()
    // Upper-left chevron leg
    ctx.moveTo(0, 195)
    ctx.lineTo(cx - 58, 146)
    // Upper-right chevron leg
    ctx.moveTo(cx + 58, 146)
    ctx.lineTo(FW, 195)
    // Lower V chevron
    ctx.moveTo(0, 350)
    ctx.lineTo(cx, 449)
    ctx.lineTo(FW, 350)
    ctx.stroke()

    // Iconic tall condensed serif "Klubowe"
    ctx.save()
    ctx.translate(cx, 272)
    ctx.scale(0.84, 1.24)
    ctx.fillStyle = b.titleText
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = '700 84px Georgia, "Times New Roman", serif'
    ctx.fillText(b.title, 0, 0)
    ctx.restore()

    // Bold vintage serif "20" inside lower hexagon triangle
    ctx.save()
    ctx.translate(cx, 358)
    ctx.scale(0.95, 1.04)
    ctx.fillStyle = b.ink
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = '700 46px Georgia, "Times New Roman", serif'
    ctx.fillText(b.count, 0, 0)
    ctx.restore()
  } else {
    // Classic Nordic framed crest layout (e.g. Karelia)
    ctx.fillStyle = b.accent
    ctx.fillRect(16, 152, FW - 32, 266)

    // Gold inner pinstripe frame
    ctx.strokeStyle = b.sealAccent
    ctx.lineWidth = 3.5
    ctx.strokeRect(26, 162, FW - 52, 246)
    ctx.lineWidth = 1.5
    ctx.strokeRect(33, 169, FW - 66, 232)

    // Subtle diamond emblem
    ctx.beginPath()
    ctx.moveTo(cx, 186)
    ctx.lineTo(cx + 22, 208)
    ctx.lineTo(cx, 230)
    ctx.lineTo(cx - 22, 208)
    ctx.closePath()
    ctx.strokeStyle = b.sealAccent
    ctx.lineWidth = 2.5
    ctx.stroke()

    // Title lettering
    ctx.save()
    ctx.translate(cx, 286)
    ctx.scale(0.9, 1.08)
    ctx.fillStyle = b.titleText
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = '700 60px Georgia, "Times New Roman", serif'
    ctx.fillText(b.title, 0, 0)
    ctx.restore()

    // Count numeral
    ctx.fillStyle = b.sealAccent
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = '700 36px Georgia, "Times New Roman", serif'
    ctx.fillText(b.count, cx, 362)
  }

  // Top-center paper closure / tax seal strip overlapping top of emblem
  const sealW = 122
  const sealH = 176
  const sealX = cx - sealW * 0.5
  ctx.save()
  ctx.fillStyle = 'rgba(35,28,16,0.14)'
  ctx.fillRect(sealX + 3, 0, sealW, sealH + 3)
  ctx.fillStyle = b.paperBg
  ctx.fillRect(sealX, 0, sealW, sealH)
  ctx.strokeStyle = 'rgba(40,34,24,0.22)'
  ctx.lineWidth = 1.5
  ctx.strokeRect(sealX, -1, sealW, sealH + 1)

  // Crimson U-notched seal emblem in upper half of closure strip
  const blkX = sealX + 14,
    blkW = sealW - 28,
    blkH = 86
  ctx.fillStyle = b.sealAccent
  ctx.fillRect(blkX, 0, blkW, blkH)
  // Top cream U-cutout matching authentic Klubowe seal
  ctx.fillStyle = b.paperBg
  ctx.beginPath()
  ctx.moveTo(cx - 26, 0)
  ctx.lineTo(cx - 22, 26)
  ctx.quadraticCurveTo(cx, 38, cx + 22, 26)
  ctx.lineTo(cx + 26, 0)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = b.ink
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(cx, 4, 15, 0.15 * Math.PI, 0.85 * Math.PI)
  ctx.stroke()

  // Framed price/origin stamp box ("CENA ZŁ 9" / "SUOMI")
  const boxX = sealX + 12,
    boxY = 112,
    boxW = sealW - 24,
    boxH = 64
  ctx.strokeStyle = b.ink
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.moveTo(boxX, boxY + boxH)
  ctx.lineTo(boxX, boxY)
  ctx.lineTo(boxX + boxW, boxY)
  ctx.lineTo(boxX + boxW, boxY + boxH)
  ctx.stroke()

  ctx.fillStyle = b.ink
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.save()
  ctx.translate(cx, boxY + 32)
  ctx.scale(0.86, 1.05)
  ctx.font = '800 18px "Manrope Variable", "Arial Narrow", sans-serif'
  ctx.fillText(b.stamp, 0, 0, boxW * 1.08)
  ctx.restore()
  ctx.restore()

  // Bottom geometric uppercase subtitle ("PAPIEROSÓW Z FILTREM")
  ctx.fillStyle = b.ink
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.save()
  ctx.translate(cx, 478)
  ctx.scale(0.95, 1.02)
  ctx.font = '700 22px "Manrope Variable", "Century Gothic", sans-serif'
  ctx.fillText(b.subtitle, 0, 0, FW - 22)
  ctx.restore()
  ctx.restore()

  // --- 2. SIDE PANEL (x: 364..512, y: 0..420) ---
  ctx.save()
  ctx.beginPath()
  ctx.rect(SX, 0, SW, SH)
  ctx.clip()

  // Continuing top red band & dark rule aligned in V with front face
  const sideScale = SH / H
  ctx.fillStyle = b.accent
  ctx.fillRect(SX, 22 * sideScale, SW, 44 * sideScale)
  ctx.fillStyle = b.ink
  ctx.fillRect(SX, 78 * sideScale, SW, 2.5)

  // Thin vintage border frame on side panel
  ctx.strokeStyle = b.ink
  ctx.lineWidth = 2.5
  ctx.strokeRect(SX + 12, 92 * sideScale, SW - 24, SH - 92 * sideScale - 14)

  // Vertical side lettering
  ctx.save()
  ctx.translate(SX + SW * 0.5, SH * 0.57)
  ctx.rotate(-Math.PI / 2)
  ctx.fillStyle = b.ink
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '700 15px "Manrope Variable", sans-serif'
  ctx.fillText(b.sideText, 0, 0, SH * 0.68)
  ctx.restore()
  ctx.restore()

  // --- 3. FOIL & FOLDED END CAP REGION (x: 364..512, y: 424..512) ---
  ctx.save()
  ctx.fillStyle = b.foil
  ctx.fillRect(SX, 424, SW, H - 424)
  // Subtle foil crinkle highlights
  for (let i = 0; i < 42; i++) {
    const x0 = SX + rnd() * SW
    const y0 = 424 + rnd() * (H - 424)
    ctx.strokeStyle =
      i % 2 ? 'rgba(255,255,255,0.28)' : 'rgba(60,55,48,0.16)'
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.moveTo(x0, y0)
    ctx.lineTo(x0 + (rnd() - 0.5) * 26, y0 + (rnd() - 0.5) * 18)
    ctx.stroke()
  }
  ctx.restore()

  tex.update()
}

/** Add a quad face with explicit UV coordinates to a Batch. */
function addTexturedQuad(
  b: Batch,
  pts: [V, V, V, V],
  n: V,
  uvs: [[number, number], [number, number], [number, number], [number, number]],
) {
  const start = b.vertices
  for (let i = 0; i < 4; i++) {
    b.vertex(pts[i], n, uvs[i][0], uvs[i][1], S.CigPack, 1)
  }
  // Two triangles: (0,1,2) and (0,2,3)
  b.idx.push(start, start + 1, start + 2, start, start + 2, start + 3)
}

/**
 * Add a 3D vintage soft cigarette pack lying flat at (px, py, pz), rotated by yaw `ry`.
 * Local +Z is the open top of the pack (where spare cigarettes peek out);
 * local +Y is the front label face; local -X..+X reads left-to-right when viewed from -Z facing +Z.
 */
export function addCigPack(
  b: Batch,
  px: number,
  py: number,
  pz: number,
  ry = Math.PI,
) {
  const hw = 0.05 // 100 mm wide
  const ht = 0.015 // 30 mm thick
  const hh = 0.07 // 140 mm tall (W/H = 0.714 matching classic Klubowe soft pack)
  const R = Matrix.RotationYawPitchRoll(ry, 0, 0)
  const xform = (x: number, y: number, z: number) =>
    V.TransformCoordinates(new V(x, y, z), R).addInPlaceFromFloats(px, py, pz)
  const xnorm = (x: number, y: number, z: number) =>
    V.TransformNormal(new V(x, y, z), R).normalize()

  const uFront0 = 0.002,
    uFront1 = 0.693
  const uSide0 = 0.715,
    uSide1 = 0.992
  const vSide0 = 0.185,
    vSide1 = 0.998
  const uFoil0 = 0.72,
    uFoil1 = 0.985,
    vFoil0 = 0.01,
    vFoil1 = 0.16

  // Front face (+Y): u left-to-right (-X..+X), v bottom-to-top (-Z..+Z)
  addTexturedQuad(
    b,
    [
      xform(-hw, ht, -hh),
      xform(hw, ht, -hh),
      xform(hw, ht, hh),
      xform(-hw, ht, hh),
    ],
    xnorm(0, 1, 0),
    [
      [uFront0, 0.002],
      [uFront1, 0.002],
      [uFront1, 0.998],
      [uFront0, 0.998],
    ],
  )

  // Back face (-Y)
  addTexturedQuad(
    b,
    [
      xform(hw, -ht, -hh),
      xform(-hw, -ht, -hh),
      xform(-hw, -ht, hh),
      xform(hw, -ht, hh),
    ],
    xnorm(0, -1, 0),
    [
      [uFront0, 0.002],
      [uFront1, 0.002],
      [uFront1, 0.998],
      [uFront0, 0.998],
    ],
  )

  // Right narrow side (+X)
  addTexturedQuad(
    b,
    [
      xform(hw, -ht, -hh),
      xform(hw, -ht, hh),
      xform(hw, ht, hh),
      xform(hw, ht, -hh),
    ],
    xnorm(1, 0, 0),
    [
      [uSide0, vSide0],
      [uSide0, vSide1],
      [uSide1, vSide1],
      [uSide1, vSide0],
    ],
  )

  // Left narrow side (-X)
  addTexturedQuad(
    b,
    [
      xform(-hw, ht, -hh),
      xform(-hw, ht, hh),
      xform(-hw, -ht, hh),
      xform(-hw, -ht, -hh),
    ],
    xnorm(-1, 0, 0),
    [
      [uSide0, vSide0],
      [uSide0, vSide1],
      [uSide1, vSide1],
      [uSide1, vSide0],
    ],
  )

  // Sealed bottom end (-Z): folded vintage paper edge
  addTexturedQuad(
    b,
    [
      xform(-hw, -ht, -hh),
      xform(hw, -ht, -hh),
      xform(hw, ht, -hh),
      xform(-hw, ht, -hh),
    ],
    xnorm(0, 0, -1),
    [
      [uFront0 + 0.02, 0.01],
      [uFront1 - 0.02, 0.01],
      [uFront1 - 0.02, 0.05],
      [uFront0 + 0.02, 0.05],
    ],
  )

  // Open top end (+Z): silver-cream foil lining & closure strip fold
  addTexturedQuad(
    b,
    [
      xform(hw, -ht, hh),
      xform(-hw, -ht, hh),
      xform(-hw, ht, hh),
      xform(hw, ht, hh),
    ],
    xnorm(0, 0, 1),
    [
      [uFoil0, vFoil0],
      [uFoil1, vFoil0],
      [uFoil1, vFoil1],
      [uFoil0, vFoil1],
    ],
  )

  // Inner crinkled foil lip protruding slightly from the torn-open top
  addTexturedQuad(
    b,
    [
      xform(-hw * 0.88, ht - 0.002, hh),
      xform(hw * 0.88, ht - 0.002, hh),
      xform(hw * 0.86, ht - 0.002, hh + 0.004),
      xform(-hw * 0.86, ht - 0.002, hh + 0.004),
    ],
    xnorm(0, 1, 0),
    [
      [uFoil0, vFoil0],
      [uFoil1, vFoil0],
      [uFoil1, vFoil1],
      [uFoil0, vFoil1],
    ],
  )

  // Spare filter cigarettes peeking naturally from the open top end (+Z)
  const offsets: [number, number, number][] = [
    [-0.031, 0.004, 0.019],
    [-0.019, -0.003, 0.013],
    [-0.007, 0.004, 0.024],
    [0.006, -0.003, 0.015],
    [0.019, 0.003, 0.011],
  ]
  for (const [ox, oy, stick] of offsets) {
    // Paper neck emerging from foil
    b.rod(
      xform(ox, oy, hh - 0.002),
      xform(ox, oy, hh + stick * 0.32),
      0.0044,
      S.Fabric,
      0.98,
      0.0044,
      8,
    )
    // Cork filter tip
    b.rod(
      xform(ox, oy, hh + stick * 0.32),
      xform(ox, oy, hh + stick),
      0.0046,
      S.Brass,
      1.05,
      0.0046,
      8,
    )
  }
}
