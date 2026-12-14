import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import type { Scene } from '@babylonjs/core/scene'
import type { V } from './geometry'
import type { Config } from './model'
import { BRUSH, createGlassField, type Brush } from './glassField'

export { BRUSH, type Brush }

// Track wiped-clear (R), breath-fogged (G) and wet-rim (B) regions of the glass
// in pane coordinates. The raster maths lives in glassField.ts so Node tests can run it.
export function windowGlass(scene: Scene, c: Config) {
  const field = createGlassField(() => c.width)
  const { data, width: w, height: h } = field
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
  let sub = new Uint8Array(0)
  /** Upload only the changed rows range through texSubImage2D, like trails.flushDirty. */
  function upload() {
    const r = field.takeDirty()
    if (!r) return
    if (r.w * r.h < w * h * 0.5) {
      try {
        const gl = (
          scene.getEngine() as unknown as { _gl?: WebGL2RenderingContext }
        )._gl
        const hw = (
          texture.getInternalTexture() as unknown as {
            _hardwareTexture?: { underlyingResource?: WebGLTexture }
          }
        )?._hardwareTexture?.underlyingResource
        if (gl && hw) {
          const need = r.w * r.h * 4
          if (sub.length < need) sub = new Uint8Array(need)
          for (let row = 0; row < r.h; row++) {
            const from = ((r.y + row) * w + r.x) * 4
            sub.set(data.subarray(from, from + r.w * 4), row * r.w * 4)
          }
          const prev = gl.getParameter(gl.TEXTURE_BINDING_2D)
          gl.bindTexture(gl.TEXTURE_2D, hw)
          gl.texSubImage2D(
            gl.TEXTURE_2D,
            0,
            r.x,
            r.y,
            r.w,
            r.h,
            gl.RGBA,
            gl.UNSIGNED_BYTE,
            sub.subarray(0, need),
          )
          gl.bindTexture(gl.TEXTURE_2D, prev)
          return
        }
      } catch {}
    }
    texture.update(data)
  }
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
  let lastBrush: Brush = BRUSH.finger
  /** Wipe with a brush, or with a plain radius (finger-style feather) for older callers. */
  function stroke(p: V, brush: Brush | number, dt = 0) {
    lastBrush =
      typeof brush === 'number'
        ? { radius: brush, feather: 0.4, wet: 0.3, speedFade: 0 }
        : brush
    field.stroke(p, lastBrush, dt)
  }
  function update(dt: number, condensation: number) {
    field.update(dt, condensation, c.fogRegrowth)
    upload()
  }
  function end() {
    field.end(lastBrush)
    upload()
  }
  return {
    texture,
    aim,
    stroke,
    fog: (p: V, radius: number, strength = 1) => field.fog(p, radius, strength),
    hasFog: field.hasFog,
    update,
    end,
    clear() {
      field.clear()
      upload()
    },
  }
}
export type Glass = ReturnType<typeof windowGlass>
