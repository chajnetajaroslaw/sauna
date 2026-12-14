import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import type { Material } from '@babylonjs/core/Materials/material'
import { Surface as S, V, pi } from './geometry'
import { clamp } from './model'
import { CIG_RADIUS, Z_FILTER_END, Z_MOUTH, Z_ROD_MAX } from './smoking'

// Parametric dynamic 3D cigarette mesh with fixed cork filter, shrinking paper,
// live glowing cherry cone, and growing organic lumpy ash column.
const SEG = 14
const RINGS = 14
const RING_VERTS = SEG + 1
const TOTAL_VERTS = RINGS * RING_VERTS + 2

export class CigaretteVisual {
  mesh: Mesh
  private pos: Float32Array
  private norm: Float32Array
  private uv: Float32Array
  private color: Float32Array
  private tipZ = Z_ROD_MAX
  private tipOffsetX = 0
  private tipOffsetY = 0
  private seed: number

  constructor(name: string, m: Material, seed = 1.37) {
    this.seed = seed
    this.pos = new Float32Array(TOTAL_VERTS * 3)
    this.norm = new Float32Array(TOTAL_VERTS * 3)
    this.uv = new Float32Array(TOTAL_VERTS * 2)
    this.color = new Float32Array(TOTAL_VERTS * 4)

    const indices: number[] = []
    const skip = new Set([2, 6, 9])
    for (let r = 0; r < RINGS - 1; r++) {
      if (skip.has(r)) continue
      for (let i = 0; i < SEG; i++) {
        const a = r * RING_VERTS + i
        const b = a + 1
        const c = (r + 1) * RING_VERTS + i
        const d = c + 1
        indices.push(a, c, b, b, c, d)
      }
    }
    const mouthCenter = RINGS * RING_VERTS
    for (let i = 0; i < SEG; i++) {
      indices.push(mouthCenter, i, i + 1)
    }
    const tipCenter = mouthCenter + 1
    const lastRing = (RINGS - 1) * RING_VERTS
    for (let i = 0; i < SEG; i++) {
      indices.push(tipCenter, lastRing + i + 1, lastRing + i)
    }

    this.mesh = new Mesh(name, m.getScene())
    this.mesh.material = m
    this.mesh.isPickable = false
    this.update(0, 0, 0, false)

    const vd = new VertexData()
    vd.positions = this.pos
    vd.normals = this.norm
    vd.uvs = this.uv
    vd.colors = this.color
    vd.indices = indices
    vd.applyToMesh(this.mesh, true)
  }

  /** Local-space position of the glowing cherry tip (for sidestream smoke & ember glow). */
  tipLocal() {
    return new V(this.tipOffsetX, this.tipOffsetY, this.tipZ)
  }

  update(burn: number, ash: number, cherry: number, lit: boolean) {
    const b = clamp(burn)
    const a = lit ? clamp(ash) : 0
    const heat = clamp(cherry)
    const burnZ = Z_FILTER_END + (Z_ROD_MAX - Z_FILTER_END) * (1 - b)
    const paperLen = Math.max(0, burnZ - Z_FILTER_END)
    const cherryLen = lit
      ? b >= 0.995
        ? 0.0022
        : 0.0046 + 0.0034 * heat
      : 0.0012
    const ashLen = a * 0.023
    const R = CIG_RADIUS

    const zCherryEnd = burnZ + cherryLen
    const zAshEnd = zCherryEnd + ashLen

    const bendX = Math.sin(this.seed * 3.1) * ashLen * 0.16
    const bendY = -ashLen * 0.18

    this.tipZ = burnZ + cherryLen * 0.72
    this.tipOffsetX = bendX * 0.25
    this.tipOffsetY = bendY * 0.25

    const preScorchZ = Z_FILTER_END + Math.max(0, paperLen - 0.0055)
    const midPaperZ = Z_FILTER_END + paperLen * 0.5
    const rings: [number, number, number, number, number, number][] = [
      // Cork filter (zone 0)
      [Z_MOUTH, R * 0.97, 0, 0, 0, 0],
      [Z_MOUTH + 0.002, R * 1.02, 0, 0.002, 0, 0],
      [Z_FILTER_END, R * 1.02, 0, Z_FILTER_END - Z_MOUTH, 0, 0],
      // Ribbed paper tube (zone 1)
      [Z_FILTER_END, R, 1, Z_FILTER_END - burnZ, 0, 0],
      [midPaperZ, R, 1, midPaperZ - burnZ, 0, 0],
      [preScorchZ, R * 0.995, 1, preScorchZ - burnZ, 0, 0],
      [burnZ, R * 0.96, 1, 0, 0, 0.03],
      // Glowing cherry (zone 2)
      [burnZ, R * 0.96, 2, 0, 0, 0.04],
      [
        burnZ + cherryLen * 0.55,
        R * (lit ? 0.92 : 0.94),
        2,
        cherryLen * 0.55,
        0.1,
        lit ? 0.09 : 0.02,
      ],
      [
        zCherryEnd,
        R * (a > 0.05 ? 0.89 : lit ? 0.66 : 0.88),
        2,
        cherryLen,
        0.2,
        lit ? 0.11 : 0.02,
      ],
      // Growing flaky ash column (zone 3)
      [
        zCherryEnd,
        R * (a > 0.05 ? 0.9 : lit ? 0.66 : 0.86),
        3,
        0,
        0.2,
        a > 0.05 ? 0.12 : 0.02,
      ],
      [
        zCherryEnd + ashLen * 0.36,
        R * (a > 0.05 ? 0.93 : 0.58),
        3,
        ashLen * 0.36,
        0.45,
        a > 0.05 ? 0.14 : 0.02,
      ],
      [
        zCherryEnd + ashLen * 0.74,
        R * (a > 0.05 ? 0.88 : 0.46),
        3,
        ashLen * 0.74,
        0.76,
        a > 0.05 ? 0.16 : 0.02,
      ],
      [
        zAshEnd,
        R * (a > 0.05 ? 0.74 : lit ? 0.34 : 0.78),
        3,
        ashLen,
        1.0,
        a > 0.05 ? 0.18 : 0.02,
      ],
    ]

    let vi = 0
    for (let r = 0; r < RINGS; r++) {
      const [z, rad, zone, stX, bendF, lump] = rings[r]
      const cx = bendX * bendF * bendF
      const cy = bendY * bendF * bendF
      const matPos = z - Z_MOUTH
      for (let i = 0; i <= SEG; i++) {
        const u = i / SEG
        const th = u * 2 * pi
        const cos = Math.cos(th)
        const sin = Math.sin(th)
        const wobble =
          lump > 0
            ? 1 +
              lump *
                (0.55 * Math.sin(th * 3 + z * 190 + this.seed) +
                  0.45 * Math.cos(th * 5 - z * 310 + this.seed * 2.1))
            : 1
        const rr = rad * wobble
        const p3 = vi * 3
        this.pos[p3] = cx + cos * rr
        this.pos[p3 + 1] = cy + sin * rr
        this.pos[p3 + 2] = z

        this.norm[p3] = cos
        this.norm[p3 + 1] = sin
        this.norm[p3 + 2] = r === RINGS - 1 ? 0.45 : r === 0 ? -0.35 : 0

        const u2 = vi * 2
        this.uv[u2] = stX
        this.uv[u2 + 1] = u

        const c4 = vi * 4
        this.color[c4] = S.Cigarette
        this.color[c4 + 1] = matPos
        this.color[c4 + 2] = heat
        this.color[c4 + 3] = zone
        vi++
      }
    }

    // Mouth cap center vertex
    {
      const p3 = vi * 3
      this.pos[p3] = 0
      this.pos[p3 + 1] = 0
      this.pos[p3 + 2] = Z_MOUTH
      this.norm[p3] = 0
      this.norm[p3 + 1] = 0
      this.norm[p3 + 2] = -1
      this.uv[vi * 2] = 0
      this.uv[vi * 2 + 1] = 0.5
      const c4 = vi * 4
      this.color[c4] = S.Cigarette
      this.color[c4 + 1] = 0
      this.color[c4 + 2] = 0
      this.color[c4 + 3] = 0
      vi++
    }

    // Front tip cap center vertex
    {
      const tipExtra = a > 0.05 ? 0.0012 : lit ? 0.0022 : 0
      const p3 = vi * 3
      this.pos[p3] = bendX
      this.pos[p3 + 1] = bendY
      this.pos[p3 + 2] = zAshEnd + tipExtra
      this.norm[p3] = 0
      this.norm[p3 + 1] = 0
      this.norm[p3 + 2] = 1
      this.uv[vi * 2] = ashLen + tipExtra
      this.uv[vi * 2 + 1] = 0.5
      const c4 = vi * 4
      this.color[c4] = S.Cigarette
      this.color[c4 + 1] = zAshEnd - Z_MOUTH
      this.color[c4 + 2] = heat
      this.color[c4 + 3] = a > 0.05 ? 3 : 2
    }

    if (this.mesh.isVerticesDataPresent('position')) {
      this.mesh.updateVerticesData('position', this.pos)
      this.mesh.updateVerticesData('normal', this.norm)
      this.mesh.updateVerticesData('uv', this.uv)
      this.mesh.updateVerticesData('color', this.color)
    }
  }

  dispose() {
    this.mesh.dispose()
  }
}
