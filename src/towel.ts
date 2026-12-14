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
    power: number,
    phase: number,
    spin: number,
    sway: number,
    wiping: boolean,
    contact: number,
    lag: number,
    dry: number,
    dryTime: number,
  ) {
    for (let left = dt; left > 0; left -= 1 / 120) {
      const step = Math.min(left, 1 / 120)
      clock += step
      for (let i = 1; i <= rows; i++) {
        const t = i / rows
        const wave = power * (1 - spin) * (1.32 + 1.36 * Math.sin(phase - t * 1.85))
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
        // Rotate the chain around the pinch with increasing lag toward the hem.
        a = angles[i || 1] + spin * power * 0.75,
        twist = spin * power * (1.1 + 1.25 * t),
        sn = Math.sin(a + twist),
        cs = Math.cos(a + twist)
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
        if (dry > 0.001) {
          const spread = smooth(t * 3)
          const flutter = Math.sin(dryTime * 5.9 - t * 2.4)
          const chestX = -0.33 * t + 0.025 * u - 0.065 * t * flutter
          const chestY = -0.047 * t + (0.019 + 0.107 * spread) * u + 0.04 * t * flutter
          const chestZ = 0.085 * spread + fold * 0.7 - 0.04 * t * flutter
          pos[k] += dry * (chestX - pos[k])
          pos[k + 1] += dry * (chestY - pos[k + 1])
          pos[k + 2] += dry * (chestZ - pos[k + 2])
        }
        if (contact > 0.001) {
          // A folded pad opens under the fist. The leading edge bunches on
          // reversal while the hem trails behind the moving wrist.
          const spread = smooth(t * 4)
          const pleat = Math.sin(t * pi * 3)
          const edge = u * (0.03 + 0.103 * spread)
          const padX = edge - 0.046 * spread + lag * t * 1.1
          const padY = 0.225 * t - 0.054 * spread + 0.012 * pleat
          const padZ = spread * (0.051 + fold * 0.32 + pleat * 0.009 - lag * u * 0.24)
          pos[k] += contact * (padX - pos[k])
          pos[k + 1] += contact * (padY - pos[k + 1])
          pos[k + 2] += contact * (padZ - pos[k + 2])
        }
      }
    }
    VertexData.ComputeNormals(pos, g.idx, normal)
    mesh.updateVerticesData('position', pos, true)
    mesh.updateVerticesData('normal', normal)
  }
  reset()
  return { mesh, drape, reset }
}
