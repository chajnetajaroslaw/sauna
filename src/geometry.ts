import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { Vector3 as V, Matrix } from '@babylonjs/core/Maths/math.vector'
import type { Material } from '@babylonjs/core/Materials/material'
export { V }
export const pi = Math.PI
export enum Surface {
  Wood,
  Steel,
  Slate,
  Rock,
  Glow,
  Fire,
  Water,
  Fabric,
  Leaf,
  Glass,
  Black,
  Brass,
  Coal,
  Clock,
  Wax,
  Snow,
  Pine,
  Bank,
  Trunk,
  Skin,
  Bark,
  /** Coloured glass. The RGB colour is stored per vertex, see Batch.paint. */
  Tint,
  EndGrain,
  Terrain,
  Creek,
  Tub,
  Lantern,
  RoofSnow,
  Print,
  TubFire,
  Cloth,
  Ember,
  Ice,
  Meat,
  Cigarette,
  BeerLabel,
  Speaker,
  BeerGlass,
  CigPack,
  PackedSnow,
  Matchbox,
}
export class Batch {
  pos: number[] = []
  norm: number[] = []
  uv: number[] = []
  color: number[] = []
  idx: number[] = []
  seed = 133
  rnd = () => {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0
    return this.seed / 4294967296
  }
  vertex(
    p: V,
    n: V,
    u: number,
    v: number,
    s: Surface,
    t: number,
    a = 0,
    b = 0,
  ) {
    this.pos.push(p.x, p.y, p.z)
    this.norm.push(n.x, n.y, n.z)
    this.uv.push(u, v)
    this.color.push(s, t, a, b)
  }
  quad(start: number, step: number) {
    this.idx.push(
      start,
      start + step,
      start + 1,
      start + 1,
      start + step,
      start + step + 1,
    )
  }
  box(
    x: number,
    y: number,
    z: number,
    X: number,
    Y: number,
    Z: number,
    s = Surface.Wood,
    t = 1,
    r = 0.005,
    ry = 0,
    rz = 0,
    rx = 0,
  ) {
    const half = [X / 2, Y / 2, Z / 2],
      R = Matrix.RotationYawPitchRoll(ry, rx, rz)
    r = Math.min(r, Math.min(...half) * 0.85)
    const u = this.rnd(),
      v = this.rnd(),
      axis = half.indexOf(Math.max(...half)),
      tint = s === 0 ? t * (0.87 + 0.22 * this.rnd()) : t
    for (let k = 0; k < 3; k++)
      for (const side of [-1, 1]) {
        const i = (k + 1) % 3,
          j = (k + 2) % 3
        const steps = (h: number) =>
          r ? [-h + r * 0.29, -h + r, h - r, h - r * 0.29] : [-h, h]
        const A = steps(half[i]),
          B = steps(half[j])
        const start = this.pos.length / 3
        A.forEach((a, ia) =>
          B.forEach((b, ib) => {
            const q = [0, 0, 0],
              n = [0, 0, 0]
            q[k] = half[k] * side
            q[i] = a
            q[j] = b
            n[k] = side
            if (r) {
              if (ia === 0 || ia === 3) n[i] = Math.sign(a)
              if (ib === 0 || ib === 3) n[j] = Math.sign(b)
              if (n[i] || n[j]) q[k] -= r * 0.29 * side
            }
            const p = V.TransformCoordinates(
                V.FromArray(q),
                R,
              ).addInPlaceFromFloats(x, y, z),
              N = V.TransformNormal(V.FromArray(n).normalize(), R)
            const h = axis === j ? j : i,
              l = h === i ? j : i
            this.vertex(
              p,
              N,
              s === 0 ? u + q[h] / 3.8 : q[i] / (2 * half[i]) + 0.5,
              s === 0 ? v + q[l] / 1.22 : q[j] / (2 * half[j]) + 0.5,
              s,
              tint,
              axis,
              side,
            )
            if (ia && ib)
              this.quad(start + (ia - 1) * B.length + ib - 1, B.length)
          }),
        )
      }
  }
  /** A quarter of a billet, with two split faces, sapwood rings and a rough rind. */
  split(a: V, b: V, radius = 0.104, roll = 0, slot = 0) {
    const axis = b.subtract(a).normalize()
    const right = V.Cross(axis, V.Up()).normalize(),
      up = V.Cross(right, axis)
    const basis = (x: number, y: number) =>
      right
        .scale(x * Math.cos(roll) - y * Math.sin(roll))
        .add(up.scale(y * Math.cos(roll) + x * Math.sin(roll)))
    const points = [basis(0, -0.55)]
    for (let i = 0; i < 7; i++) {
      const angle = (i - 3) * 0.255
      points.push(
        basis(
          Math.sin(angle),
          Math.cos(angle) - 0.55 + 0.035 * Math.sin(i * 17),
        ),
      )
    }
    const ends = [a, b].map((p, i) =>
      points.map((q) => p.add(q.scale(radius * (i ? 1 : 0.98)))),
    )
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8
      const normal = V.Cross(points[j].subtract(points[i]), axis).normalize()
      const start = this.vertices
      const rind = i !== 0 && j !== 0
      for (const end of [0, 1])
        for (const k of [i, j])
          this.vertex(
            ends[end][k],
            normal,
            end * 0.38,
            rind ? (k - 1) / 6 : k === 0 ? 0 : 1,
            slot ? Surface.Coal : rind ? Surface.Bark : Surface.Wood,
            slot || 1.42,
          )
      this.quad(start, 2)
    }
    for (const end of [0, 1]) {
      const start = this.vertices
      ends[end].forEach((p, i) => {
        const q = points[i].subtract(points[0])
        this.vertex(
          p,
          axis.scale(2 * end - 1),
          V.Dot(q, right),
          V.Dot(q, up),
          slot ? Surface.Coal : Surface.EndGrain,
          slot || 1,
        )
        if (i > 1) this.idx.push(start, start + i - 1, start + i)
      })
    }
  }
  rod(
    a: V,
    b: V,
    r: number,
    s = Surface.Steel,
    t = 1,
    top = r,
    seg = 24,
    caps = true,
  ) {
    const d = b.subtract(a),
      len = d.length(),
      up = d.normalize(),
      side = V.Cross(up, Math.abs(up.y) > 0.9 ? V.Right() : V.Up()).normalize(),
      front = V.Cross(up, side)
    const start = this.pos.length / 3
    for (let i = 0; i <= seg; i++) {
      const th = (i * 2 * pi) / seg,
        n = side.scale(Math.cos(th)).add(front.scale(Math.sin(th)))
      const m = n.add(up.scale((r - top) / len)).normalize()
      for (let j = 0; j <= 1; j++) {
        const p = (j ? b : a).add(n.scale(j ? top : r))
        this.vertex(p, m, len * j * 0.6, i / seg, s, t)
      }
      if (i) this.quad(start + (i - 1) * 2, 2)
    }
    if (caps)
      for (const j of [0, 1]) {
        const st = this.pos.length / 3
        for (let i = 0; i <= seg; i++) {
          const th = (i * 2 * pi) / seg,
            x = Math.cos(th),
            z = Math.sin(th)
          const p = (j ? b : a)
            .add(side.scale(x * (j ? top : r)))
            .add(front.scale(z * (j ? top : r)))
          this.vertex(
            p,
            up.scale(2 * j - 1),
            x * 0.5 + 0.5,
            z * 0.5 + 0.5,
            s,
            t,
          )
          if (i >= 2) this.idx.push(st, st + i - 1, st + i)
        }
      }
  }
  cyl(
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    s = Surface.Steel,
    t = 1,
    top = r,
    caps = true,
    seg = 48,
  ) {
    this.rod(
      new V(x, y - h / 2, z),
      new V(x, y + h / 2, z),
      r,
      s,
      t,
      top,
      seg,
      caps,
    )
  }
  oval(
    x: number,
    y: number,
    z: number,
    X: number,
    Y: number,
    Z: number,
    s: Surface,
    t = 1,
    rough = 0,
    rz = 0,
    ry = 0,
    seg = 12,
  ) {
    const st = this.pos.length / 3,
      R = Matrix.RotationYawPitchRoll(ry, 0, rz),
      seed = this.rnd() * 50
    for (let i = 0; i <= seg; i++)
      for (let j = 0; j <= seg / 2; j++) {
        const th = (i * 2 * pi) / seg,
          ph = (j * 2 * pi) / seg
        const a = Math.sin(ph) * Math.cos(th),
          b = Math.cos(ph),
          c = Math.sin(ph) * Math.sin(th)
        const n = V.TransformNormal(new V(a / X, b / Y, c / Z), R).normalize()
        const f =
          1 +
          rough *
            (Math.sin(seed + a * 5 + b * 2) * 0.6 +
              Math.sin(seed * 3 + c * 6 - b * 4) * 0.4)
        this.vertex(
          V.TransformCoordinates(
            new V(a * X * f, b * Y * f, c * Z * f),
            R,
          ).addInPlaceFromFloats(x, y, z),
          n,
          i / seg,
          (j * 2) / seg,
          s,
          t,
          seed,
        )
        if (i && j) this.quad(st + (i - 1) * (seg / 2 + 1) + j - 1, seg / 2 + 1)
      }
  }
  /** Store an RGB colour on every vertex added since `from` (Surface.Tint). */
  paint(from: number, rgb: readonly number[]) {
    for (let i = from; i < this.pos.length / 3; i++)
      if (this.color[i * 4] === Surface.Tint)
        this.color.splice(i * 4 + 1, 3, rgb[0], rgb[1], rgb[2])
  }
  get vertices() {
    return this.pos.length / 3
  }
  build(name: string, m: Material, dynamic = false) {
    const mesh = new Mesh(name, m.getScene()),
      data = new VertexData()
    data.positions = this.pos
    data.normals = this.norm
    data.indices = this.idx
    data.uvs = this.uv
    data.colors = this.color
    data.applyToMesh(mesh, dynamic)
    mesh.material = m
    mesh.isPickable = false
    return mesh
  }
}
