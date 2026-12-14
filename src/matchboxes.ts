import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import type { Scene } from '@babylonjs/core/scene'
import { Batch, Surface as S, V } from './geometry'

export type MatchboxBrand = {
  id: string
  name: string
  /**
   * Optional 2:3 flat label image in `public/` (e.g. 'matches-gluszec.webp').
   * When present it is drawn full-bleed onto the top & bottom label panels;
   * otherwise a procedural vintage label is painted from the palette below.
   */
  image?: string
  paperBg: string
  sleeveBg: string
  accent: string
  ink: string
  title: string
  subtitle: string
  footerLeft: string
  footerRight: string
  strikerBg: string
}

/**
 * Matchbox brand registry — add or replace an entry here (and drop an optional
 * 2:3 label image in `public/`) to make another zapałki design selectable in
 * Settings & Customize, just like beerBrands and cigaretteBrands.
 */
export const matchboxBrands: MatchboxBrand[] = [
  {
    id: 'gluszec',
    name: 'Zapałki · Głuszec',
    image: 'matches-gluszec.webp',
    paperBg: '#ebe4d2',
    sleeveBg: '#e4dcc8',
    accent: '#9c3621',
    ink: '#1e1c19',
    title: 'ZAPAŁKI',
    subtitle: 'Chrońmy ptaki…',
    footerLeft: 'BEZPIECZNE',
    footerRight: '40 SZT.',
    strikerBg: '#2e1d16',
  },
  {
    id: 'nordic-sauna',
    name: 'Nordic Sauna',
    paperBg: '#f1e7cf',
    sleeveBg: '#a6331c',
    accent: '#c23a1d',
    ink: '#201814',
    title: 'LÖYLY',
    subtitle: 'SAFETY MATCHES',
    footerLeft: 'FINLAND',
    footerRight: '45 STICKS',
    strikerBg: '#2b1a14',
  },
]

export function getMatchboxBrand(index: number): MatchboxBrand {
  return matchboxBrands[index] ?? matchboxBrands[0]
}

const imageCache = new Map<string, HTMLImageElement>()
const pendingBrand = new WeakMap<DynamicTexture, number>()

export function createMatchboxTexture(scene: Scene, brandIndex = 0) {
  const tex = new DynamicTexture(
    'matchTex',
    { width: 768, height: 768 },
    scene,
    true,
    Texture.TRILINEAR_SAMPLINGMODE,
  )
  tex.wrapU = Texture.CLAMP_ADDRESSMODE
  tex.wrapV = Texture.CLAMP_ADDRESSMODE
  tex.anisotropicFilteringLevel = 4
  paintMatchboxBrand(tex, brandIndex)
  return tex
}

function drawProceduralLabel(
  ctx: CanvasRenderingContext2D,
  b: MatchboxBrand,
  W: number,
  H: number,
) {
  ctx.save()
  ctx.fillStyle = b.paperBg
  ctx.fillRect(0, 0, W, H)

  // Outer retro border
  ctx.strokeStyle = b.ink
  ctx.lineWidth = 8
  ctx.strokeRect(24, 24, W - 48, H - 48)
  ctx.strokeStyle = b.accent
  ctx.lineWidth = 3
  ctx.strokeRect(36, 36, W - 72, H - 72)

  // Header
  ctx.fillStyle = b.ink
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '900 72px Georgia, "Times New Roman", serif'
  ctx.fillText(b.title, W / 2, 118, W - 96)

  ctx.fillStyle = b.accent
  ctx.font = 'italic 700 28px Georgia, "Times New Roman", serif'
  ctx.fillText(b.subtitle, W / 2, 180, W - 104)

  // Stylized flame / emblem medallion in the center
  ctx.save()
  ctx.translate(W / 2, 416)
  ctx.fillStyle = b.accent
  ctx.beginPath()
  ctx.arc(0, 0, 140, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = b.paperBg
  ctx.beginPath()
  ctx.arc(0, 0, 120, 0, Math.PI * 2)
  ctx.fill()
  // Crisp woodcut flame silhouette
  ctx.fillStyle = b.accent
  ctx.beginPath()
  ctx.moveTo(0, -96)
  ctx.bezierCurveTo(56, -34, 72, 32, 0, 86)
  ctx.bezierCurveTo(-72, 32, -56, -34, 0, -96)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = b.ink
  ctx.beginPath()
  ctx.moveTo(0, -40)
  ctx.bezierCurveTo(26, -6, 32, 30, 0, 62)
  ctx.bezierCurveTo(-32, 30, -26, -6, 0, -40)
  ctx.closePath()
  ctx.fill()
  ctx.restore()

  // Footer details
  ctx.fillStyle = b.ink
  ctx.font = '800 24px "Manrope Variable", Arial, sans-serif'
  ctx.textAlign = 'left'
  ctx.fillText(b.footerLeft, 48, H - 64)
  ctx.textAlign = 'right'
  ctx.fillText(b.footerRight, W - 48, H - 64)
  ctx.restore()
}

function drawAtlasSides(
  ctx: CanvasRenderingContext2D,
  b: MatchboxBrand,
  seedStart: number,
) {
  let seed = seedStart
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }

  // Right column (x: 520..768): top = phosphorus striker strip, bottom = cardboard sleeve edge
  const sx = 520,
    sw = 248

  // 1. Phosphorus striker strip (y: 0..520)
  ctx.save()
  ctx.fillStyle = b.strikerBg
  ctx.fillRect(sx, 0, sw, 520)
  // Stippled red-brown phosphorus grit
  for (let i = 0; i < 3200; i++) {
    const x = sx + rnd() * sw
    const y = rnd() * 520
    const tone = rnd()
    ctx.fillStyle =
      tone > 0.65
        ? 'rgba(130, 56, 36, 0.42)'
        : tone > 0.3
          ? 'rgba(20, 11, 8, 0.48)'
          : 'rgba(186, 118, 86, 0.22)'
    ctx.fillRect(x, y, 2 + rnd() * 2.5, 2 + rnd() * 2.5)
  }
  // Subtle diagonal match strike scratches
  ctx.strokeStyle = 'rgba(218, 188, 152, 0.14)'
  ctx.lineWidth = 2
  for (let i = 0; i < 14; i++) {
    const y0 = 30 + rnd() * 440
    ctx.beginPath()
    ctx.moveTo(sx + 16 + rnd() * 50, y0)
    ctx.lineTo(sx + sw - 16 - rnd() * 50, y0 + (rnd() - 0.5) * 48)
    ctx.stroke()
  }
  ctx.restore()

  // 2. Sleeve cardboard edge swatch (y: 528..768)
  ctx.save()
  ctx.fillStyle = b.sleeveBg
  ctx.fillRect(sx, 528, sw, 240)
  for (let i = 0; i < 900; i++) {
    const x = sx + rnd() * sw
    const y = 528 + rnd() * 240
    ctx.fillStyle =
      rnd() > 0.5 ? 'rgba(0,0,0,0.045)' : 'rgba(255,255,255,0.06)'
    ctx.fillRect(x, y, 1 + rnd() * 4, 1 + rnd() * 2)
  }
  ctx.restore()
}

export function paintMatchboxBrand(tex: DynamicTexture, brandIndex: number) {
  const b = getMatchboxBrand(brandIndex)
  const ctx = tex.getContext() as CanvasRenderingContext2D
  const labelW = 512,
    H = 768
  pendingBrand.set(tex, brandIndex)

  drawAtlasSides(ctx, b, 4219 + brandIndex * 131)
  drawProceduralLabel(ctx, b, labelW, H)
  tex.update()

  if (!b.image || typeof Image === 'undefined') return
  const base =
    (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/'
  const url = `${base}${b.image}`
  const applyImage = (img: HTMLImageElement) => {
    if (pendingBrand.get(tex) !== brandIndex) return
    ctx.drawImage(img, 0, 0, labelW, H)
    tex.update()
  }
  const cached = imageCache.get(url)
  if (cached && cached.complete && cached.naturalWidth > 0) {
    applyImage(cached)
    return
  }
  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.onload = () => {
    imageCache.set(url, img)
    applyImage(img)
  }
  img.src = url
}

function addQuad(
  b: Batch,
  pts: [V, V, V, V],
  n: V,
  uvs: [[number, number], [number, number], [number, number], [number, number]],
) {
  const start = b.vertices
  for (let i = 0; i < 4; i++) {
    b.vertex(pts[i], n, uvs[i][0], uvs[i][1], S.Matchbox, 1)
  }
  b.idx.push(start, start + 1, start + 2, start, start + 2, start + 3)
}

/**
 * Add a UV-mapped vintage 3D matchbox centered at the origin:
 * - Local X: width (44 mm), Local Y: height (17 mm), Local Z: length (66 mm, exact 2:3)
 * - Top (+Y) & bottom (-Y): full-bleed vintage label upright from -Z (bottom) to +Z (top)
 * - Long sides (±X): textured dark phosphorus striker strips with cardboard rim
 * - Open +Z end: partially slid-out inner birch tray with golden aspen matchsticks
 */
export function addMatchbox(g: Batch) {
  const hw = 0.022 // 44 mm wide
  const ht = 0.0085 // 17 mm thick
  const hl = 0.033 // 66 mm long (exact 2:3 aspect ratio)

  // Label UV region (x: 0..512 of 768)
  const uL0 = 0.002,
    uL1 = 510 / 768
  // Striker UV region (x: 524..764, y: 4..516 -> v: 1 - y/768)
  const uS0 = 526 / 768,
    uS1 = 762 / 768
  const vS0 = 256 / 768,
    vS1 = 762 / 768
  // Cardboard edge UV region (x: 524..764, y: 536..760 -> v: 0.01..0.30)
  const uE0 = 528 / 768,
    uE1 = 760 / 768
  const vE0 = 10 / 768,
    vE1 = 228 / 768

  // Top label face (+Y): u left-to-right (-X..+X), v bottom-to-top (-Z..+Z)
  addQuad(
    g,
    [
      new V(-hw, ht, -hl),
      new V(hw, ht, -hl),
      new V(hw, ht, hl),
      new V(-hw, ht, hl),
    ],
    new V(0, 1, 0),
    [
      [uL0, 0.002],
      [uL1, 0.002],
      [uL1, 0.998],
      [uL0, 0.998],
    ],
  )
  // Bottom label face (-Y)
  addQuad(
    g,
    [
      new V(hw, -ht, -hl),
      new V(-hw, -ht, -hl),
      new V(-hw, -ht, hl),
      new V(hw, -ht, hl),
    ],
    new V(0, -1, 0),
    [
      [uL0, 0.002],
      [uL1, 0.002],
      [uL1, 0.998],
      [uL0, 0.998],
    ],
  )

  // Both long sides (±X): paperboard frame + textured phosphorus striker strip
  const sh = ht * 0.78 // striker strip half-height
  const sl = hl * 0.94 // striker strip half-length
  for (const side of [-1, 1] as const) {
    const x = side * hw
    const n = new V(side, 0, 0)
    const zA = side > 0 ? -hl : hl
    const zB = side > 0 ? hl : -hl
    addQuad(
      g,
      [
        new V(x, -ht, zA),
        new V(x, -ht, zB),
        new V(x, ht, zB),
        new V(x, ht, zA),
      ],
      n,
      [
        [uE0, vE0],
        [uE1, vE0],
        [uE1, vE1],
        [uE0, vE1],
      ],
    )
    const xs = side * (hw + 0.00035)
    const szA = side > 0 ? -sl : sl
    const szB = side > 0 ? sl : -sl
    addQuad(
      g,
      [
        new V(xs, -sh, szA),
        new V(xs, -sh, szB),
        new V(xs, sh, szB),
        new V(xs, sh, szA),
      ],
      n,
      [
        [uS0, vS0],
        [uS1, vS0],
        [uS1, vS1],
        [uS0, vS1],
      ],
    )
  }

  // Closed bottom end (-Z) of the outer sleeve
  addQuad(
    g,
    [
      new V(hw, -ht, -hl),
      new V(-hw, -ht, -hl),
      new V(-hw, ht, -hl),
      new V(hw, ht, -hl),
    ],
    new V(0, 0, -1),
    [
      [uE0, vE0],
      [uE1, vE0],
      [uE1, vE1],
      [uE0, vE1],
    ],
  )

  // Partially slid-out inner birch/paperboard tray peeking out +Z
  const trayW = hw * 1.78
  const trayH = ht * 1.62
  const trayL = hl * 1.68
  const trayZ = hl * 0.34
  // Tray floor & low side/front walls so the golden sticks sit cleanly inside
  g.box(0, -trayH * 0.44, trayZ, trayW, 0.0018, trayL, S.Wood, 1.38, 0.0004)
  for (const s of [-1, 1]) {
    g.box(
      s * (trayW * 0.5 - 0.001),
      0,
      trayZ,
      0.0018,
      trayH,
      trayL,
      S.Wood,
      1.34,
      0.0004,
    )
  }
  g.box(
    0,
    -trayH * 0.12,
    trayZ + trayL * 0.5 - 0.001,
    trayW,
    trayH * 0.72,
    0.0018,
    S.Wood,
    1.36,
    0.0004,
  )

  // Golden-yellow aspen matchsticks with dark burgundy-brown striker heads
  for (let i = -3; i <= 3; i++) {
    const x = i * 0.0046
    const stagger = (i % 2 ? 0.0022 : -0.001) + (Math.abs(i) === 3 ? -0.0016 : 0)
    const zEnd = hl + 0.0115 + stagger
    const yStick = -0.001 + (i % 2 ? 0.0018 : 0)
    g.rod(
      new V(x, yStick - 0.0005, hl * 0.2),
      new V(x + (i % 2 ? 0.0004 : -0.0003), yStick, zEnd - 0.0022),
      0.00135,
      S.Wood,
      1.52,
      0.00135,
      6,
    )
    const h0 = g.vertices
    g.oval(
      x + (i % 2 ? 0.0004 : -0.0003),
      yStick,
      zEnd,
      0.0022,
      0.0021,
      0.0029,
      S.Tint,
      1,
      0,
      0,
      0,
      6,
    )
    g.paint(h0, [0.46, 0.13, 0.11])
  }
}
