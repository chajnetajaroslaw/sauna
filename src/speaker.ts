import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import type { Scene } from '@babylonjs/core/scene'
import type { Material } from '@babylonjs/core/Materials/material'
import { Batch, Surface as S, V, pi } from './geometry'
import { dimensions, type Config } from './model'

export type SpeakerFinish = {
  id: string
  name: string
  swatch: string
  fabricBase: string
  fabricHi: string
  fabricLo: string
  badgeBg: string
  badgeBorder: string
  badgeText: string
  accent: string
  radiatorBg: string
}

export const speakerFinishes: SpeakerFinish[] = [
  {
    id: 'obsidian',
    name: 'Obsidian',
    swatch: '#23262c',
    fabricBase: '#1d2025',
    fabricHi: '#343942',
    fabricLo: '#111317',
    badgeBg: '#ff5218',
    badgeBorder: '#f4f1ec',
    badgeText: '#ffffff',
    accent: '#ff5218',
    radiatorBg: '#1c1e22',
  },
  {
    id: 'teal',
    name: 'Nordic Teal',
    swatch: '#1c6b78',
    fabricBase: '#175965',
    fabricHi: '#298392',
    fabricLo: '#0d3942',
    badgeBg: '#ff5b1f',
    badgeBorder: '#e8f4f5',
    badgeText: '#ffffff',
    accent: '#ff5b1f',
    radiatorBg: '#16353c',
  },
  {
    id: 'crimson',
    name: 'Ember Red',
    swatch: '#a6262a',
    fabricBase: '#8f1f24',
    fabricHi: '#bd3a3f',
    fabricLo: '#5c1115',
    badgeBg: '#ff6422',
    badgeBorder: '#fff3e8',
    badgeText: '#ffffff',
    accent: '#ff6d29',
    radiatorBg: '#2b1617',
  },
  {
    id: 'sand',
    name: 'Birch Sand',
    swatch: '#b09d86',
    fabricBase: '#9a8974',
    fabricHi: '#bcab95',
    fabricLo: '#6e604f',
    badgeBg: '#e84c17',
    badgeBorder: '#241e19',
    badgeText: '#fffaf2',
    accent: '#e84c17',
    radiatorBg: '#3b332b',
  },
]

export function getSpeakerFinish(index: number): SpeakerFinish {
  return speakerFinishes[index] ?? speakerFinishes[0]
}

/** World position of the JBL-inspired speaker resting on the cooler lower west bench. */
export function speakerSpot(c: Config) {
  const { w } = dimensions(c)
  return new V(-w + 0.93, 0.3965, 0.62)
}

export function createSpeakerTexture(scene: Scene, colorIndex = 0) {
  const tex = new DynamicTexture(
    'speakerTex',
    { width: 512, height: 512 },
    scene,
    true,
    Texture.TRILINEAR_SAMPLINGMODE,
  )
  tex.wrapU = Texture.CLAMP_ADDRESSMODE
  tex.wrapV = Texture.CLAMP_ADDRESSMODE
  tex.anisotropicFilteringLevel = 4
  paintSpeakerTexture(tex, colorIndex)
  return tex
}

export function paintSpeakerTexture(tex: DynamicTexture, colorIndex: number) {
  const f = getSpeakerFinish(colorIndex)
  const ctx = tex.getContext() as CanvasRenderingContext2D
  const W = 512,
    H = 512

  ctx.fillStyle = f.fabricBase
  ctx.fillRect(0, 0, W, H)

  // --- ZONE 1 (y: 0..320, v: 1.0..0.375): Acoustic woven mesh fabric ---
  const meshH = 320
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, W, meshH)
  ctx.clip()

  ctx.fillStyle = f.fabricBase
  ctx.fillRect(0, 0, W, meshH)

  // Subtle cylindrical depth shading across weave
  const shade = ctx.createLinearGradient(0, 0, 0, meshH)
  shade.addColorStop(0, 'rgba(0,0,0,0.18)')
  shade.addColorStop(0.25, 'rgba(255,255,255,0.06)')
  shade.addColorStop(0.5, 'rgba(255,255,255,0.08)')
  shade.addColorStop(0.75, 'rgba(0,0,0,0.2)')
  shade.addColorStop(1, 'rgba(0,0,0,0.28)')
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, W, meshH)

  // Fine cross-hatched JBL-style woven acoustic textile pattern
  const cell = 6
  for (let y = 0; y < meshH; y += cell) {
    for (let x = 0; x < W; x += cell) {
      const alt = ((x / cell) + (y / cell)) % 2 === 0
      ctx.fillStyle = alt ? f.fabricHi : f.fabricLo
      ctx.globalAlpha = alt ? 0.36 : 0.42
      ctx.fillRect(x, y, cell - 1, cell * 0.55)
      ctx.fillStyle = alt ? f.fabricLo : f.fabricHi
      ctx.globalAlpha = 0.25
      ctx.fillRect(x + 1, y + cell * 0.5, cell - 2, cell * 0.42)
    }
  }
  ctx.globalAlpha = 1

  // Dark rubberized seam bands along the very back (y near 0 and 320) & bottom strip (y ~ 240)
  ctx.fillStyle = '#121316'
  ctx.fillRect(0, 0, W, 14)
  ctx.fillRect(0, meshH - 14, W, 14)

  // Subtle recessed matte rubber control strip along the TOP (y = 80, φ = +π/2)
  ctx.fillStyle = 'rgba(12, 13, 16, 0.45)'
  ctx.beginPath()
  ctx.roundRect(118, 66, 276, 28, 12)
  ctx.fill()

  // Crisp front JBL-inspired badge centered at (256, 160) (φ = 0, dead front +Z)
  const bw = 96,
    bh = 52,
    bx = 256 - bw / 2,
    by = 160 - bh / 2

  // Soft drop shadow behind metal emblem
  ctx.fillStyle = 'rgba(0,0,0,0.52)'
  ctx.beginPath()
  ctx.roundRect(bx - 3, by - 2, bw + 6, bh + 7, 8)
  ctx.fill()

  // Outer crisp border
  ctx.fillStyle = f.badgeBorder
  ctx.beginPath()
  ctx.roundRect(bx - 2, by - 2, bw + 4, bh + 4, 7)
  ctx.fill()

  // Vibrant signature orange plate
  const badgeGrad = ctx.createLinearGradient(bx, by, bx, by + bh)
  badgeGrad.addColorStop(0, f.badgeBg)
  badgeGrad.addColorStop(1, '#d83a08')
  ctx.fillStyle = badgeGrad
  ctx.beginPath()
  ctx.roundRect(bx + 1, by + 1, bw - 2, bh - 2, 5)
  ctx.fill()

  // Signature tiny upward acoustic triangle accent above the J/B
  ctx.fillStyle = f.badgeText
  ctx.beginPath()
  ctx.moveTo(256, by + 6)
  ctx.lineTo(251, by + 12)
  ctx.lineTo(261, by + 12)
  ctx.closePath()
  ctx.fill()

  // Bold geometric JBL lettering
  ctx.fillStyle = f.badgeText
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '900 32px "Arial Black", Impact, sans-serif'
  ctx.fillText('JBL', 256, by + bh * 0.6)

  // Subtle waterproof USB-C port flap on back center (y ~ 8)
  ctx.fillStyle = '#24272d'
  ctx.fillRect(228, 2, 56, 9)
  ctx.restore()

  // --- ZONE 2 (y: 332..512, x: 0..180): Circular Passive Bass Radiator Diaphragm ---
  const cx = 90,
    cy = 422,
    rad = 84
  ctx.save()
  // Matte dark rubber surround
  ctx.fillStyle = '#101215'
  ctx.fillRect(0, 330, 184, 182)

  // Outer ribbed rubber surround gradient
  const rimGrad = ctx.createRadialGradient(cx, cy, rad * 0.62, cx, cy, rad)
  rimGrad.addColorStop(0, '#14161a')
  rimGrad.addColorStop(0.55, '#2b2e35')
  rimGrad.addColorStop(0.85, '#15171b')
  rimGrad.addColorStop(1, '#090a0c')
  ctx.fillStyle = rimGrad
  ctx.beginPath()
  ctx.arc(cx, cy, rad, 0, Math.PI * 2)
  ctx.fill()

  // Signature vibrant orange acoustic ring
  ctx.strokeStyle = f.accent
  ctx.lineWidth = 5
  ctx.beginPath()
  ctx.arc(cx, cy, rad * 0.66, 0, Math.PI * 2)
  ctx.stroke()

  // Brushed anodized center cap
  const capGrad = ctx.createRadialGradient(
    cx - 12,
    cy - 14,
    4,
    cx,
    cy,
    rad * 0.61,
  )
  capGrad.addColorStop(0, '#3e434d')
  capGrad.addColorStop(0.55, f.radiatorBg)
  capGrad.addColorStop(1, '#121418')
  ctx.fillStyle = capGrad
  ctx.beginPath()
  ctx.arc(cx, cy, rad * 0.61, 0, Math.PI * 2)
  ctx.fill()

  // Subtle concentric acoustic grooves
  ctx.strokeStyle = 'rgba(255,255,255,0.07)'
  ctx.lineWidth = 1.2
  for (const r of [0.34, 0.44, 0.53]) {
    ctx.beginPath()
    ctx.arc(cx, cy, rad * r, 0, Math.PI * 2)
    ctx.stroke()
  }

  // Iconic bold exclamation "!" emblem in center of passive radiator
  ctx.fillStyle = f.accent
  ctx.beginPath()
  ctx.moveTo(cx - 7, cy - 28)
  ctx.lineTo(cx + 7, cy - 28)
  ctx.lineTo(cx + 4.5, cy + 8)
  ctx.lineTo(cx - 4.5, cy + 8)
  ctx.closePath()
  ctx.fill()

  ctx.beginPath()
  ctx.arc(cx, cy + 21, 6, 0, Math.PI * 2)
  ctx.fill()

  ctx.restore()

  tex.update()
}

export type SpeakerProp = {
  root: TransformNode
  setVisible(on: boolean): void
  update(time: number, energy: number): void
  dispose(): void
}

/** Build a detailed JBL Charge/Flip-inspired portable Bluetooth speaker. */
export function buildSpeaker(c: Config, m: Material): SpeakerProp {
  const scene = m.getScene()
  const root = new TransformNode('jbl speaker', scene)
  const spot = speakerSpot(c)
  root.position.copyFrom(spot)
  // Face local +Z toward the center of the sauna & the player spawn point.
  root.rotation.y = 2.28

  const cy = 0.049 // Cylinder centerline height above bench surface
  const body = new Batch()

  // 1. Sculpted barrel acoustic-mesh body (local X from -0.096 to +0.096)
  // Profile: [x, radius], slightly barreled in the middle like JBL Charge 5.
  const rings: [number, number][] = []
  const nx = 14
  const halfLen = 0.095
  for (let i = 0; i <= nx; i++) {
    const t = i / nx // 0..1 (u = 0 at +X = viewer's left, u = 1 at -X = viewer's right)
    const s = t * 2 - 1 // -1..+1
    const x = (0.5 - t) * (halfLen * 2)
    const r = 0.0472 - 0.0052 * s * s * Math.abs(s)
    rings.push([x, r])
  }
  const seg = 36
  for (let k = 0; k < rings.length - 1; k++) {
    const [x0, r0] = rings[k]
    const [x1, r1] = rings[k + 1]
    const u0 = k / nx
    const u1 = (k + 1) / nx
    const dx = x1 - x0
    const dr = r1 - r0
    const len = Math.hypot(dx, dr) || 1
    const nxComp = -dr / len
    const nrComp = Math.abs(dx) / len
    const start = body.vertices
    for (let j = 0; j <= seg; j++) {
      const f = j / seg
      const phi = -pi + f * 2 * pi // -pi (back) -> 0 (front +Z) -> +pi (back)
      const v = 0.375 + f * 0.625 // Zone 1 in speakerTex
      const cz = Math.cos(phi)
      const sy = Math.sin(phi)
      const n = new V(nxComp, sy * nrComp, cz * nrComp).normalize()
      body.vertex(new V(x0, cy + sy * r0, cz * r0), n, u0, v, S.Speaker, 1)
      body.vertex(new V(x1, cy + sy * r1, cz * r1), n, u1, v, S.Speaker, 1)
      if (j) body.quad(start + (j - 1) * 2, 2)
    }
  }

  // 2. Rubberized protective end bumper rings & signature corner guard fins
  for (const sign of [-1, 1]) {
    // Tapered protective outer collar ring
    const colStart = body.vertices
    const xIn = sign * 0.093
    const xOut = sign * 0.115
    const rIn = 0.0432
    const rOut = 0.0398
    for (let j = 0; j <= 32; j++) {
      const th = (j * 2 * pi) / 32
      const sy = Math.sin(th)
      const cz = Math.cos(th)
      const n = new V(sign * 0.25, sy, cz).normalize()
      body.vertex(
        new V(xIn, cy + sy * rIn, cz * rIn),
        n,
        0,
        j / 32,
        S.Black,
        1,
      )
      body.vertex(
        new V(xOut, cy + sy * rOut, cz * rOut),
        n,
        1,
        j / 32,
        S.Black,
        1,
      )
      if (j) body.quad(colStart + (j - 1) * 2, 2)
    }
    // Inner dark recessed ring wall around the passive radiator
    body.rod(
      new V(sign * 0.096, cy, 0),
      new V(sign * 0.114, cy, 0),
      0.0355,
      S.Black,
      1,
      0.0355,
      28,
      true,
    )
    // 3 signature JBL protective bumper fins around each endcap
    for (let f = 0; f < 3; f++) {
      const ang = f * ((2 * pi) / 3) + pi / 6
      const fy = cy + Math.sin(ang) * 0.0385
      const fz = Math.cos(ang) * 0.0385
      body.box(
        sign * 0.114,
        fy,
        fz,
        0.012,
        0.014,
        0.018,
        S.Black,
        1,
        0.003,
        0,
        0,
        ang,
      )
    }
  }

  // 3. Weighted rubberized non-slip base strip so it rests solidly on the cedar bench
  body.box(0, 0.0055, 0, 0.148, 0.011, 0.052, S.Black, 1, 0.004)
  // Subtle ribbed rubber foot pads
  for (const sx of [-0.056, 0, 0.056]) {
    body.box(sx, 0.002, 0, 0.026, 0.004, 0.054, S.Steel, 0.35, 0.001)
  }

  // 4. Tactile raised silicone top control buttons (Power, Bluetooth, -, +, Play)
  const topY = cy + 0.0472
  // Recessed dark silicone island on top
  body.box(0, topY - 0.001, 0.003, 0.112, 0.004, 0.019, S.Black, 1, 0.002)
  // Minus "-" button (viewer left-center)
  body.box(0.038, topY + 0.002, 0.003, 0.011, 0.0035, 0.0028, S.Steel, 1.5, 0.0008)
  // Plus "+" button
  body.box(0.018, topY + 0.002, 0.003, 0.011, 0.0035, 0.0028, S.Steel, 1.5, 0.0008)
  body.box(0.018, topY + 0.002, 0.003, 0.0028, 0.0035, 0.011, S.Steel, 1.5, 0.0008)
  // Power button (center pill with subtle glowing LED dot!)
  body.cyl(-0.002, topY + 0.0018, 0.003, 0.0065, 0.0032, S.Steel, 1.35, 0.0065, true, 16)
  // Bluetooth button
  body.cyl(-0.022, topY + 0.0018, 0.003, 0.0058, 0.0032, S.Steel, 1.4, 0.0058, true, 16)
  // Play button (viewer right-center)
  body.box(-0.04, topY + 0.002, 0.003, 0.009, 0.0035, 0.008, S.Steel, 1.5, 0.0015, pi / 4)

  // 5. Glowing horizontal status / battery LED bar right beneath the front JBL badge!
  // Encoded with Surface.Speaker and id.y = 2.0 so surface.frag illuminates it dynamically!
  for (let i = -2; i <= 2; i++) {
    body.box(
      i * 0.0072,
      cy - 0.0265,
      0.0398,
      0.0046,
      0.0022,
      0.003,
      S.Speaker,
      2,
      0.0006,
      0,
      0,
      0.55,
    )
  }
  // Tiny power LED ring dot on top power button
  body.cyl(-0.002, topY + 0.0037, 0.003, 0.0022, 0.0008, S.Speaker, 2, 0.0022, true, 10)

  // 6. Small woven strap loop on the back-left corner for authentic portable look
  body.rod(
    new V(0.098, cy + 0.016, -0.028),
    new V(0.114, cy + 0.02, -0.044),
    0.0032,
    S.Black,
    1,
    0.0032,
    8,
  )
  body.rod(
    new V(0.098, cy - 0.01, -0.028),
    new V(0.114, cy + 0.02, -0.044),
    0.0032,
    S.Black,
    1,
    0.0032,
    8,
  )

  const mainMesh = body.build('jbl body', m)
  mainMesh.parent = root

  // 7. Dual side Passive Bass Radiators (separate child meshes so they physically pump!)
  const makeRadiator = (side: -1 | 1) => {
    const rBatch = new Batch()
    const rad = 0.035
    const rSeg = 32
    // Outer rubber suspension ring
    rBatch.rod(
      new V(-side * 0.005, 0, 0),
      new V(side * 0.002, 0, 0),
      rad,
      S.Black,
      1,
      rad * 0.96,
      rSeg,
      false,
    )
    // Textured passive bass diaphragm face (mapped to Zone 2 of speakerTex: center (90,422), r=84 in 512px)
    const cxU = 90 / 512
    const cyV = 1 - 422 / 512
    const rUV = 82 / 512
    const centerIdx = rBatch.vertices
    rBatch.vertex(
      new V(side * 0.0035, 0, 0),
      new V(side, 0, 0),
      cxU,
      cyV,
      S.Speaker,
      1,
    )
    for (let i = 0; i <= rSeg; i++) {
      const th = (i * 2 * pi) / rSeg
      const sy = Math.sin(th)
      const cz = Math.cos(th)
      // Keep the "!" emblem upright on both left & right ends
      const u = cxU + side * cz * rUV
      const v = cyV + sy * rUV
      const xFace = side * (0.0018 + 0.001 * Math.cos(th * 0))
      rBatch.vertex(
        new V(xFace, sy * rad * 0.94, cz * rad * 0.94),
        new V(side, sy * 0.14, cz * 0.14).normalize(),
        u,
        v,
        S.Speaker,
        1,
      )
      if (i >= 1) {
        if (side > 0) rBatch.idx.push(centerIdx, centerIdx + i, centerIdx + i + 1)
        else rBatch.idx.push(centerIdx, centerIdx + i + 1, centerIdx + i)
      }
    }
    const mesh = rBatch.build(
      side > 0 ? 'jbl radiator left' : 'jbl radiator right',
      m,
    )
    mesh.parent = root
    mesh.position.set(side * 0.111, cy, 0)
    return mesh
  }

  const leftRad = makeRadiator(1)
  const rightRad = makeRadiator(-1)

  const setVisible = (on: boolean) => {
    root.setEnabled(on)
  }
  setVisible(c.speaker)

  const update = (time: number, energy: number) => {
    if (!root.isEnabled()) return
    // Realistic multi-harmonic bass thump excursion when music or YouTube plays
    const beat =
      energy > 0.01
        ? energy *
          (0.45 +
            0.35 * Math.pow(0.5 + 0.5 * Math.sin(time * 8.4), 3) +
            0.2 * Math.sin(time * 22.5))
        : 0
    const push = beat * 0.0048
    leftRad.position.x = 0.111 + push
    rightRad.position.x = -0.111 - push
    const pulseScale = 1 + beat * 0.025
    leftRad.scaling.set(1, pulseScale, pulseScale)
    rightRad.scaling.set(1, pulseScale, pulseScale)
  }

  return {
    root,
    setVisible,
    update,
    dispose() {
      mainMesh.dispose()
      leftRad.dispose()
      rightRad.dispose()
      root.dispose()
    },
  }
}
