import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import type { Scene } from '@babylonjs/core/scene'
import type { V } from './geometry'
import type { Config } from './model'

// Track wiped-clear (R) and breath-fogged (G) regions of the glass in pane coordinates.
export function windowGlass(scene: Scene, c: Config) {
  const w = 512,
    h = 256,
    data = new Uint8Array(w * h * 4)
  const texture = RawTexture.CreateRGBATexture(
    data,
    w,
    h,
    scene,
    false,
    false,
    Texture.BILINEAR_SAMPLINGMODE,
  )
  texture.wrapU = texture.wrapV = Texture.CLAMP_ADDRESSMODE
  let previous: V | undefined,
    dirty = false,
    marked = false,
    fogged = false,
    age = 0
  function aim(eye: V, dir: V, maxDist = 2.42) {
    if (!c.window || eye.z >= 1.97 || dir.z < 0.05) return
    const distance = (1.97 - eye.z) / dir.z
    if (distance > maxDist) return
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
          if (d < 1) {
            const idx = (y * w + x) * 4
            const v = Math.min(255, (1 - d) * 1010)
            data[idx] = Math.max(data[idx], v)
            data[idx + 1] = Math.max(0, data[idx + 1] - Math.round(v * 1.1))
          }
        }
    }
    previous = p
    dirty = marked = true
  }
  /** Reverse of wiping: exhaling directly on the glass paints soft condensation fog. */
  function fog(p: V, radius: number, strength = 1) {
    const span = c.width - 1.79
    const rx = (radius * w) / span,
      ry = (radius * h) / 1.457
    const cx = ((p.x + c.width / 2 - 0.19) * w) / span
    const cy = ((p.y - 0.928) * h) / 1.457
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
        if (d < 1) {
          const falloff = (1 - d) * (1 - d)
          const idx = (y * w + x) * 4
          const add = Math.round(falloff * 135 * strength)
          data[idx] = Math.max(0, data[idx] - Math.round(add * 1.6))
          data[idx + 1] = Math.min(255, data[idx + 1] + add)
        }
      }
    dirty = fogged = true
  }
  function update(dt: number, condensation: number) {
    age += dt
    if ((marked || fogged) && age > 0.3) {
      const fadeClear = 1 + Math.round(condensation * 2)
      const fadeFog = condensation > 0.2 ? 1 : 2
      marked = false
      fogged = false
      for (let i = 0; i < data.length; i += 4) {
        if (data[i]) {
          data[i] = Math.max(0, data[i] - fadeClear)
          if (data[i]) marked = true
        }
        if (data[i + 1]) {
          data[i + 1] = Math.max(0, data[i + 1] - fadeFog)
          if (data[i + 1]) fogged = true
        }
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
    fog,
    hasFog: () => fogged,
    update,
    end,
    clear() {
      end()
      data.fill(0)
      dirty = true
      marked = false
      fogged = false
    },
  }
}
export type Glass = ReturnType<typeof windowGlass>
