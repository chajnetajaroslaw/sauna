import type { Material } from '@babylonjs/core/Materials/material'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { Batch, Surface, V, pi } from './geometry'
import { clamp, smooth } from './model'

// A chain of damped joints carries the folds. Integrate angles, then reconstruct
// fixed-length segments so a fast camera turn cannot stretch the fabric.
export function towel(m: Material) {
  const g = new Batch(),
    rows = 24,
    cols = 16,
    stride = cols + 1
  const angles = new Float32Array(rows + 1),
    speed = new Float32Array(rows + 1)
  for (let i = 0; i <= rows; i++)
    for (let j = 0; j <= cols; j++) {
      g.vertex(
        new V(0, -i / rows, 0),
        V.Forward(),
        j / cols,
        i / rows,
        Surface.Cloth,
        1,
      )
      if (i && j) g.quad((i - 1) * stride + j - 1, stride)
    }
  const mesh = g.build('towel', m, true)
  const pos = new Float32Array(g.pos),
    normal = new Float32Array(g.norm)
  let clock = 0
  function reset() {
    speed.fill(0)
    angles.fill(0.35)
    clock = 0
  }
  function drape(
    dt: number,
    age: number,
    spin: boolean,
    sway: number,
    wiping: boolean,
  ) {
    const power = Math.sin(pi * smooth(age / 1.12))
    const turn = 4 * pi * smooth(age / 1.12)
    for (let left = dt; left > 0; left -= 1 / 120) {
      const step = Math.min(left, 1 / 120)
      clock += step
      for (let i = 1; i <= rows; i++) {
        const t = i / rows
        const lag = age - t * 0.16
        const wave =
          power *
          (spin
            ? 1.57 - 1.42 * Math.cos(turn - t * 2.7)
            : 1.35 + 1.32 * Math.sin(lag * 11))
        const goal = wiping
          ? 2.71
          : 0.63 -
            0.59 * t +
            wave +
            clamp(sway, -0.52, 0.52) * t +
            0.07 * Math.sin(clock * 3 - t * 4)
        const stiffness = 31 - 17 * t
        speed[i] +=
          ((goal - angles[i]) * stiffness * stiffness -
            1.52 * stiffness * speed[i]) *
          step
        angles[i] += step * speed[i]
      }
    }
    let x = 0,
      y = 0,
      z = 0
    for (let i = 0; i <= rows; i++) {
      const t = i / rows,
        a = angles[i || 1],
        sn = Math.sin(a),
        cs = Math.cos(a)
      if (i) {
        x -= 0.022 * sn
        y -= 0.022 * cs
        z += 0.008 + 0.004 * Math.sin(6 * t + clock * 3) * power
      }
      const width = 0.019 + (0.105 + power * 0.047) * smooth(t * 2.4)
      for (let j = 0; j <= cols; j++) {
        const u = (2 * j) / cols - 1,
          k = 3 * (i * stride + j)
        const fold =
          (0.005 + 0.025 * smooth(t * 3)) * Math.sin(u * 9 + t * 2 + power * 3)
        pos[k] = x + cs * u * width
        pos[k + 1] = y - sn * u * width + 0.009 * t * Math.cos(u * 8)
        pos[k + 2] = z + fold + 0.025 * u * t
      }
    }
    VertexData.ComputeNormals(pos, g.idx, normal)
    mesh.updateVerticesData('position', pos, true)
    mesh.updateVerticesData('normal', normal)
  }
  reset()
  return { mesh, drape, reset }
}
