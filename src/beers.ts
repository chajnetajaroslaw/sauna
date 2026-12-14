import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import type { Scene } from '@babylonjs/core/scene'
import type { Material } from '@babylonjs/core/Materials/material'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Batch, Surface as S, V, pi } from './geometry'

export type BeerBrand = {
  id: string
  name: string
  abv: string
  banner: string
  title: [string, string]
  tagline: string[]
  backInfo: string
  glass: [number, number, number]
  liquid: [number, number, number]
  cap: [number, number, number]
  labelBg: string
  bannerBg: string
  bannerText: string
  titleText: string
  neckBorder: string
}

/**
 * Beer brand registry — add a new entry here to make another beer brand
 * selectable in Settings with its own bottle glass, cap, and label artwork.
 */
export const beerBrands: BeerBrand[] = [
  {
    id: 'mocny-full',
    name: 'Mocny Full',
    abv: '7%',
    banner: 'KIPER FULL JEST COOL',
    title: ['MOCNY', 'FULL'],
    tagline: ['7%', 'złagodzi', 'Twoje', 'życie'],
    backInfo: 'PIWO JASNE PEŁNE · ALK. 7,0% OBJ. · 500 ML',
    glass: [0.33, 0.125, 0.024],
    liquid: [0.88, 0.37, 0.042],
    cap: [0.09, 0.09, 0.1],
    labelBg: '#f4d318',
    bannerBg: '#16429e',
    bannerText: '#f7d826',
    titleText: '#141517',
    neckBorder: '#16429e',
  },
  {
    id: 'loyly-lager',
    name: 'Löyly Lager',
    abv: '5.2%',
    banner: 'NORDIC SAUNA BREW',
    title: ['LÖYLY', 'LAGER'],
    tagline: ['5.2%', 'cold-brewed', 'by the', 'lake'],
    backInfo: 'CRISP NORDIC LAGER · ALC. 5.2% VOL · 500 ML',
    glass: [0.11, 0.28, 0.085],
    liquid: [0.92, 0.56, 0.09],
    cap: [0.68, 0.48, 0.18],
    labelBg: '#efe5cc',
    bannerBg: '#1f4a37',
    bannerText: '#f5d487',
    titleText: '#1e1913',
    neckBorder: '#1f4a37',
  },
]

export function getBeerBrand(index: number): BeerBrand {
  return beerBrands[index] ?? beerBrands[0]
}

export function createBeerTexture(scene: Scene, brandIndex = 0) {
  const tex = new DynamicTexture(
    'beerLabelTex',
    { width: 512, height: 512 },
    scene,
    true,
    Texture.TRILINEAR_SAMPLINGMODE,
  )
  tex.hasAlpha = true
  tex.wrapU = Texture.WRAP_ADDRESSMODE
  tex.wrapV = Texture.CLAMP_ADDRESSMODE
  tex.anisotropicFilteringLevel = 4
  paintBeerBrand(tex, brandIndex)
  return tex
}

export function paintBeerBrand(tex: DynamicTexture, brandIndex: number) {
  const b = getBeerBrand(brandIndex)
  const ctx = tex.getContext() as CanvasRenderingContext2D
  const W = 512,
    H = 512
  ctx.clearRect(0, 0, W, H)

  // --- 1. TOP REGION (y: 0..174, v: 1.0..0.66): V-shaped Neck Collar ---
  ctx.save()
  // Collar band with iconic downward V-point centered on the front (x = 256).
  const collarPath = (inset: number) => {
    ctx.beginPath()
    ctx.moveTo(0, 26 + inset)
    ctx.lineTo(130, 32 + inset)
    ctx.lineTo(256, 56 + inset)
    ctx.lineTo(382, 32 + inset)
    ctx.lineTo(W, 26 + inset)
    ctx.lineTo(W, 114 - inset)
    ctx.lineTo(382, 120 - inset)
    ctx.lineTo(256, 162 - inset)
    ctx.lineTo(130, 120 - inset)
    ctx.lineTo(0, 114 - inset)
    ctx.closePath()
  }
  collarPath(0)
  ctx.fillStyle = b.neckBorder
  ctx.fill()
  collarPath(10)
  ctx.fillStyle = b.labelBg
  ctx.fill()

  ctx.fillStyle = b.titleText
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '900 28px "Arial Black", Impact, sans-serif'
  ctx.fillText(b.title[0], 256, 92)
  ctx.font = '900 26px "Arial Black", Impact, sans-serif'
  ctx.fillText(b.title[1], 256, 121)
  ctx.restore()

  // --- 2. BOTTOM REGION (y: 192..512, v: 0.625..0.0): Main Body Label ---
  const top = 194,
    lh = H - top
  ctx.save()
  ctx.fillStyle = b.labelBg
  ctx.fillRect(0, top, W, lh)

  // Subtle vertical print grain / satin warmth
  const grad = ctx.createLinearGradient(0, top, W, top)
  grad.addColorStop(0, 'rgba(0,0,0,0.06)')
  grad.addColorStop(0.5, 'rgba(255,255,255,0.06)')
  grad.addColorStop(1, 'rgba(0,0,0,0.06)')
  ctx.fillStyle = grad
  ctx.fillRect(0, top, W, lh)

  // Signature top royal-blue banner stripe
  const bannerH = 44
  ctx.fillStyle = b.bannerBg
  ctx.fillRect(0, top, W, bannerH)

  // Banner slogan centered on front (x = 256) and echoed cleanly on sides
  ctx.fillStyle = b.bannerText
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '800 18px "Arial Narrow", "Manrope Variable", sans-serif'
  ctx.fillText(b.banner, 256, top + bannerH * 0.53)
  ctx.font = '700 13px "Arial Narrow", sans-serif'
  ctx.fillText(b.banner, 52, top + bannerH * 0.53)
  ctx.fillText(b.banner, 460, top + bannerH * 0.53)

  // Iconic giant bold black stacked title ("MOCNY" / "FULL")
  ctx.fillStyle = b.titleText
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.save()
  ctx.translate(256, top + 114)
  ctx.scale(0.92, 1.12)
  ctx.font = '900 62px "Arial Black", Impact, sans-serif'
  ctx.fillText(b.title[0], 0, 0)
  ctx.restore()

  ctx.save()
  ctx.translate(256, top + 180)
  ctx.scale(0.95, 1.14)
  ctx.font = '900 64px "Arial Black", Impact, sans-serif'
  ctx.fillText(b.title[1], 0, 0)
  ctx.restore()

  // Tiny ® mark
  ctx.font = '700 14px sans-serif'
  ctx.fillText('®', 344, top + 152)

  // Slightly tilted classic monospace/typewriter tagline ("7% / złagodzi / Twoje / życie")
  ctx.save()
  ctx.translate(256, top + 254)
  ctx.rotate(-0.07)
  ctx.fillStyle = b.titleText
  ctx.font = '700 17px "Courier New", monospace'
  const lines = b.tagline
  const step = 18
  const y0 = -((lines.length - 1) * step) / 2
  lines.forEach((line, i) => ctx.fillText(line, 0, y0 + i * step))
  ctx.restore()

  // Authentic back-label details near u = 0 / 1 seam
  ctx.fillStyle = 'rgba(20,21,23,0.78)'
  ctx.font = '700 10px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(b.backInfo, 52, top + 92, 92)
  ctx.fillText(b.backInfo, 460, top + 92, 92)
  // Minimalist barcode block on back seam
  for (let i = 0; i < 18; i++) {
    const bw = i % 3 === 0 ? 3 : 1.5
    ctx.fillRect(18 + i * 3.8, top + 230, bw, 46)
    ctx.fillRect(430 + i * 3.8, top + 230, bw, 46)
  }
  ctx.restore()

  tex.update()
}

/** Add a revolved cylinder/frustum strip with exact front-centered UVs (u=0.5 faces -Z). */
function addLabelStrip(
  g: Batch,
  rings: [number, number, number][], // [y, radius, v]
  seg = 36,
) {
  for (let r = 0; r < rings.length - 1; r++) {
    const [y0, r0, v0] = rings[r]
    const [y1, r1, v1] = rings[r + 1]
    const dy = y1 - y0
    const dr = r0 - r1
    const len = Math.hypot(dy, dr) || 1
    const ny = dr / len
    const nr = dy / len
    const start = g.vertices
    for (let i = 0; i <= seg; i++) {
      const u = i / seg
      const th = (u - 0.5) * 2 * pi
      const sx = Math.sin(th)
      const sz = -Math.cos(th)
      const n = new V(sx * nr, ny, sz * nr).normalize()
      g.vertex(new V(sx * r0, y0, sz * r0), n, u, v0, S.BeerLabel, 1)
      g.vertex(new V(sx * r1, y1, sz * r1), n, u, v1, S.BeerLabel, 1)
      if (i) g.quad(start + (i - 1) * 2, 2)
    }
  }
}

/** Smooth curved 500ml Polish amber beer bottle with Mocny Full body & V-neck labels. */
/** A single translucent silhouette, built only on the first long G press. */
export function bottlePreview(scene: Scene) {
  const mat = new ShaderMaterial('placement', scene, {
    vertexSource: `
      precision highp float;
      attribute vec3 position, normal;
      uniform mat4 worldViewProjection, world;
      uniform vec3 eye;
      varying float rim;
      varying float base;
      void main(){
        vec3 p=(world*vec4(position,1.)).xyz;
        rim=1.-abs(dot(normalize(eye-p),mat3(world)*normal));
        base=smoothstep(-0.089,-0.091,position.y);
        gl_Position=worldViewProjection*vec4(position,1.);
      }`,
    fragmentSource: `
      precision highp float;
      varying float rim;
      varying float base;
      uniform float valid;
      void main(){
        vec3 tint=mix(vec3(1.,.34,.19),vec3(.52,1.,.86),valid);
        float alpha=mix(.30+.62*rim*rim,.86,base);
        gl_FragColor=vec4(tint,alpha);
      }`,
  }, {
    attributes: ['position', 'normal'],
    uniforms: ['worldViewProjection', 'world', 'eye', 'valid'],
    needAlphaBlending: true,
  })
  mat.backFaceCulling = false
  const g = new Batch()
  const profile = [[-.095,.036],[-.088,.041],[.06,.041],[.128,.021],[.19,.016],[.21,.019]]
  for (let i = 1; i < profile.length; i++) {
    const [y, r] = profile[i - 1], [top, radius] = profile[i]
    g.rod(new V(0, y, 0), new V(0, top, 0), r, S.Tint, 1, radius, 16, false)
  }
  g.cyl(0, .21, 0, .019, .008, S.Tint, 1, .019, true, 16)
  // Crisp surface footprint ring around the bottle base for exact placement alignment.
  const ringSeg = 24, rIn = 0.045, rOut = 0.066, ringY = -0.092
  const ringStart = g.vertices
  for (let i = 0; i <= ringSeg; i++) {
    const a = (i / ringSeg) * 2 * pi
    const ca = Math.cos(a), sa = Math.sin(a)
    g.vertex(new V(ca * rOut, ringY, sa * rOut), V.Up(), i / ringSeg, 1, S.Tint, 1)
    g.vertex(new V(ca * rIn, ringY, sa * rIn), V.Up(), i / ringSeg, 0, S.Tint, 1)
    if (i) g.quad(ringStart + (i - 1) * 2, 2)
  }
  const mesh = g.build('beer placement preview', mat)
  mesh.isPickable = false
  return { mesh, mat }
}

export function buildBeerBottle(
  m: Material,
  brandIndex = 0,
  name = 'beer',
  initialFill = -1,
) {
  const b = getBeerBrand(brandIndex)
  const g = new Batch()

  // Smooth multi-segment NRW/long-neck bottle glass contour [y, radius]
  const profile: [number, number][] = [
    [-0.095, 0.036],
    [-0.088, 0.041],
    [0.048, 0.041],
    [0.068, 0.039],
    [0.088, 0.0335],
    [0.108, 0.026],
    [0.128, 0.021],
    [0.155, 0.0178],
    [0.188, 0.0156],
    [0.196, 0.0185],
    [0.204, 0.0182],
    [0.209, 0.0155],
  ]
  const seg = 32
  const yMin = -0.095,
    ySpan = 0.209 - yMin
  for (let k = 0; k < profile.length - 1; k++) {
    const [y0, r0] = profile[k]
    const [y1, r1] = profile[k + 1]
    const h0 = (y0 - yMin) / ySpan
    const h1 = (y1 - yMin) / ySpan
    const dy = y1 - y0
    const dr = r0 - r1
    const len = Math.hypot(dy, dr) || 1
    const ny = dr / len
    const nr = dy / len
    const start = g.vertices
    for (let i = 0; i <= seg; i++) {
      const th = (i * 2 * pi) / seg
      const cx = Math.cos(th)
      const cz = Math.sin(th)
      const n = new V(cx * nr, ny, cz * nr).normalize()
      g.vertex(new V(cx * r0, y0, cz * r0), n, h0, i / seg, S.BeerGlass, 1)
      g.vertex(new V(cx * r1, y1, cz * r1), n, h1, i / seg, S.BeerGlass, 1)
      if (i) g.quad(start + (i - 1) * 2, 2)
    }
  }
  // Base disk
  const baseStart = g.vertices
  for (let i = 0; i <= seg; i++) {
    const th = (i * 2 * pi) / seg
    g.vertex(
      new V(Math.cos(th) * 0.036, -0.095, Math.sin(th) * 0.036),
      new V(0, -1, 0),
      0,
      i / seg,
      S.BeerGlass,
      1,
    )
    if (i >= 2) g.idx.push(baseStart, baseStart + i - 1, baseStart + i)
  }
  g.paint(0, [b.glass[0], b.glass[1], initialFill])

  // Main wrap-around body label (y: -0.072 .. +0.044, v: 0.0 .. 0.62)
  addLabelStrip(g, [
    [-0.072, 0.0416, 0.0],
    [0.044, 0.0416, 0.62],
  ])

  // Curved V-chevron neck collar label conforming to the bottle shoulder/neck
  addLabelStrip(g, [
    [0.094, 0.0319, 0.66],
    [0.108, 0.0267, 0.77],
    [0.128, 0.0217, 0.9],
    [0.144, 0.0196, 1.0],
  ])

  // Dark mouth opening rim
  g.cyl(0, 0.209, 0, 0.013, 0.002, S.Steel, 0.2)

  const mesh = g.build(name, m, true)
  const glassVertCount = (profile.length - 1) * (seg + 1) * 2 + (seg + 1)
  const colorData = new Float32Array(g.color)
  let lastFill = initialFill
  const setFill = (fill: number) => {
    const v = fill < 0 ? -1 : Math.max(0, Math.min(1, fill))
    if (Math.abs(v - lastFill) < 0.002) return
    lastFill = v
    for (let i = 0; i < glassVertCount; i++) {
      colorData[i * 4 + 3] = v
    }
    mesh.updateVerticesData('color', colorData)
  }

  // Brand-tinted crown cap with 18 crimped flutes
  const lid = new Batch()
  lid.cyl(0, 0, 0, 0.0195, 0.011, S.Tint, 1)
  for (let i = 0; i < 18; i++)
    lid.cyl(
      0.0195 * Math.sin((i * pi) / 9),
      -0.002,
      0.0195 * Math.cos((i * pi) / 9),
      0.002,
      0.0095,
      S.Tint,
      1,
      0.002,
      true,
      5,
    )
  lid.paint(0, b.cap)
  const cap = lid.build('crown cap', m)
  cap.parent = mesh
  cap.position.y = 0.213

  // Beer liquid, meniscus, foam head & rising carbonation are rendered inside
  // the BeerGlass shader (surface.frag) so nothing ever pokes through the glass.
  const emptyLiquid = new Batch()
  emptyLiquid.cyl(0, 0, 0, 0.001, 0.001, S.Tint, 1, 0.001, false, 4)
  const liquid = emptyLiquid.build('amber lager', m)
  liquid.parent = mesh
  liquid.setEnabled(false)

  const emptyFoam = new Batch()
  emptyFoam.cyl(0, 0, 0, 0.001, 0.001, S.Fabric, 1, 0.001, false, 4)
  const foam = emptyFoam.build('foam', m)
  foam.parent = mesh
  foam.setEnabled(false)

  return { mesh, cap, liquid, foam, setFill }
}
