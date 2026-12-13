import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import type { Scene } from '@babylonjs/core/scene'
import type { V } from './geometry'
import type { Config } from './model'

// Track the dry part of the glass in pane coordinates, independent of resolution.
export function windowGlass(scene: Scene, c: Config) {
  const w = 512,
    h = 256,
    data = new Uint8Array(w * h)
  const texture = RawTexture.CreateRTexture(
    data,
    w,
    h,
    scene,
    false,
    false,
    Texture.BILINEAR_SAMPLINGMODE,
    0,
  )
  texture.wrapU = texture.wrapV = Texture.CLAMP_ADDRESSMODE
  let previous: V | undefined,
    dirty = false,
    marked = false,
    age = 0
  function aim(eye: V, dir: V) {
    if (!c.window || eye.z >= 1.97 || dir.z < 0.05) return
    const distance = (1.97 - eye.z) / dir.z
    if (distance > 2.42) return
    const p = eye.add(dir.scale(distance))
    if (
      p.x > -c.width / 2 + 0.19 &&
      p.x < c.width / 2 - 1.6 &&
      p.y > 0.928 &&
      p.y < 2.385
    )
      return p
  }
  function stroke(p: V, radius: number) {
    const from = previous ?? p
    const span = c.width - 1.79
    const steps =
      Math.ceil(Math.hypot(p.x - from.x, p.y - from.y) / (radius * 0.38)) || 1
    const rx = (radius * w) / span,
      ry = (radius * h) / 1.457
    for (let i = 1; i <= steps; i++) {
      const cx =
        ((from.x + ((p.x - from.x) * i) / steps + c.width / 2 - 0.19) * w) /
        span
      const cy = ((from.y + ((p.y - from.y) * i) / steps - 0.928) * h) / 1.457
      for (
        let y = Math.max(0, Math.floor(cy - ry));
        y < Math.min(h, cy + ry);
        y++
      )
        for (
          let x = Math.max(0, Math.floor(cx - rx));
          x < Math.min(w, cx + rx);
          x++
        ) {
          const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2
          if (d < 1)
            data[y * w + x] = Math.max(
              data[y * w + x],
              Math.min(255, (1 - d) * 1010),
            )
        }
    }
    previous = p
    dirty = marked = true
  }
  function update(dt: number, condensation: number) {
    age += dt
    if (marked && age > 0.3) {
      const fade = 1 + Math.round(condensation * 2)
      marked = false
      for (let i = 0; i < data.length; i++)
        if (data[i]) {
          data[i] = Math.max(0, data[i] - fade)
          marked = true
        }
      dirty = true
      age = 0
    }
    if (dirty) {
      texture.update(data)
      dirty = false
    }
  }
  function end() {
    previous = undefined
  }
  return {
    texture,
    aim,
    stroke,
    update,
    end,
    clear() {
      end()
      data.fill(0)
      dirty = true
      marked = false
    },
  }
}
export type Glass = ReturnType<typeof windowGlass>
