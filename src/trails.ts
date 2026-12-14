import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import type { Scene } from '@babylonjs/core/scene'
import type { Sound } from './audio'
import type { Config, Sauna } from './model'
import { clamp } from './model'
import type { V } from './geometry'

// A world-space RGBA snow field covering [-12..12] x [-16..8]:
//   R: footprint compression + melted groove depression
//   G: yellow snow stain saturation
//   B: snow melt depth (thaws down through snowpack to slush/ground)
//   A: fresh liquid wetness sheen (glistens then freezes)
export function trails(scene: Scene, sound: Sound) {
  const size = 768,
    scale = size / 24,
    pixels = new Uint8Array(size * size * 4)
  const texture = RawTexture.CreateRGBATexture(
    pixels,
    size,
    size,
    scene,
    false,
    false,
    Texture.BILINEAR_SAMPLINGMODE,
    0,
  )
  texture.wrapU = texture.wrapV = Texture.CLAMP_ADDRESSMODE
  let foot = 1,
    travel = 0,
    age = 0,
    cover = 0,
    lastSeason = -1
  let marked = false
  let dirty = false
  let dMinX = size,
    dMinY = size,
    dMaxX = -1,
    dMaxY = -1
  let subBuf = new Uint8Array(64 * 64 * 4)

  function markRect(x0: number, y0: number, x1: number, y1: number) {
    const cx0 = Math.max(0, x0),
      cy0 = Math.max(0, y0),
      cx1 = Math.min(size - 1, x1),
      cy1 = Math.min(size - 1, y1)
    if (cx0 > cx1 || cy0 > cy1) return
    if (cx0 < dMinX) dMinX = cx0
    if (cy0 < dMinY) dMinY = cy0
    if (cx1 > dMaxX) dMaxX = cx1
    if (cy1 > dMaxY) dMaxY = cy1
    dirty = true
    marked = true
  }

  function flushDirty() {
    if (!dirty) return
    dirty = false
    const w = dMaxX - dMinX + 1
    const h = dMaxY - dMinY + 1
    const x0 = dMinX
    const y0 = dMinY
    dMinX = dMinY = size
    dMaxX = dMaxY = -1
    if (w <= 0 || h <= 0) return

    // Fast path: upload only the tiny dirty sub-rectangle via WebGL texSubImage2D.
    if (w * h < size * size * 0.25) {
      try {
        const engine = scene.getEngine() as unknown as {
          _gl?: WebGLRenderingContext | WebGL2RenderingContext
        }
        const gl = engine?._gl
        const hw = (
          texture.getInternalTexture() as unknown as {
            _hardwareTexture?: { underlyingResource?: WebGLTexture }
          }
        )?._hardwareTexture?.underlyingResource
        if (gl && hw) {
          const needed = w * h * 4
          if (subBuf.length < needed) subBuf = new Uint8Array(needed)
          for (let row = 0; row < h; row++) {
            const srcStart = ((y0 + row) * size + x0) * 4
            subBuf.set(
              pixels.subarray(srcStart, srcStart + w * 4),
              row * w * 4,
            )
          }
          const prev = gl.getParameter(gl.TEXTURE_BINDING_2D)
          gl.bindTexture(gl.TEXTURE_2D, hw)
          gl.texSubImage2D(
            gl.TEXTURE_2D,
            0,
            x0,
            y0,
            w,
            h,
            gl.RGBA,
            gl.UNSIGNED_BYTE,
            subBuf.subarray(0, needed),
          )
          gl.bindTexture(gl.TEXTURE_2D, prev)
          return
        }
      } catch {}
    }
    texture.update(pixels)
  }

  function clear() {
    pixels.fill(0)
    texture.update(pixels)
    travel = age = 0
    marked = false
    dirty = false
    dMinX = dMinY = size
    dMaxX = dMaxY = -1
  }

  function stamp(x: number, z: number, yaw: number) {
    const sn = Math.sin(yaw),
      cs = Math.cos(yaw)
    const cx = Math.round((x + 12 + 0.106 * cs * foot) * scale)
    const cz = Math.round((z + 16 - 0.106 * sn * foot) * scale)
    for (let i = -6; i <= 6; i++)
      for (let j = -6; j <= 6; j++) {
        const px = cx + i,
          pz = cz + j
        if (px < 0 || px >= size || pz < 0 || pz >= size) continue
        const u = (i * cs - j * sn) / 2.33,
          v = (i * sn + j * cs) / 5.16
        const d = Math.min(
          u * u + ((v - 0.26) / 0.73) ** 2,
          1.3 * u * u + ((v + 0.63) / 0.39) ** 2,
        )
        if (d < 1) {
          const idx = (pz * size + px) * 4
          pixels[idx] = Math.max(pixels[idx], Math.min(255, 340 * (1 - d)))
        }
      }
    foot = -foot
    markRect(cx - 6, cz - 6, cx + 6, cz + 6)
  }

  /** Paint warm yellow snow & melt a realistic carved channel where hot pee lands. */
  function paintPee(x: number, z: number, power = 1, radiusMeters = 0.115) {
    if (cover <= 0.06) return
    const cx = Math.round((x + 12) * scale)
    const cz = Math.round((z + 16) * scale)
    const radPx = Math.max(3, Math.ceil(radiusMeters * scale))
    if (
      cx + radPx < 0 ||
      cx - radPx >= size ||
      cz + radPx < 0 ||
      cz - radPx >= size
    )
      return
    const invR = 1 / radPx
    for (let j = -radPx; j <= radPx; j++) {
      const pz = cz + j
      if (pz < 0 || pz >= size) continue
      for (let i = -radPx; i <= radPx; i++) {
        const px = cx + i
        if (px < 0 || px >= size) continue
        const dist = Math.hypot(i, j) * invR
        if (dist >= 1) continue
        // Subtle deterministic grain so capillary edges look organic, never flat circles.
        const grain =
          0.86 +
          0.28 *
            Math.abs(Math.sin(px * 12.9898 + pz * 78.233))
        const soft = (1 - dist) * (1 - dist) * grain
        const core = Math.pow(Math.max(0, 1 - dist * 1.25), 2.0) * grain
        const idx = (pz * size + px) * 4
        // G: crisp bright yellow snow staining
        const nextYellow = Math.min(255, pixels[idx + 1] + soft * power * 42)
        // B: warm urine gradually melts through snow when dwelling on one spot
        const nextMelt = Math.min(255, pixels[idx + 2] + core * power * 7.5)
        // R: gentle carved channel depression
        const nextDepth = Math.max(
          pixels[idx],
          Math.min(220, nextMelt * 0.85 + core * power * 18),
        )
        // A: fresh wet glistening sheen
        const nextWet = Math.min(255, pixels[idx + 3] + soft * power * 95)
        pixels[idx] = nextDepth
        pixels[idx + 1] = nextYellow
        pixels[idx + 2] = nextMelt
        pixels[idx + 3] = nextWet
      }
    }
    markRect(cx - radPx, cz - radPx, cx + radPx, cz + radPx)
  }

  function update(
    c: Config,
    s: Sauna,
    dt: number,
    p: V,
    yaw: number,
    dist: number,
    weather: number,
    onSnow: boolean,
  ) {
    if (c.season !== lastSeason) {
      cover = c.season === 0 ? 1 : 0
      lastSeason = c.season
      clear()
    }
    cover = clamp(
      cover +
        dt *
          (weather === 2
            ? 0.012
            : weather === 3
              ? -0.021
              : c.season === 0
                ? 0
                : -0.004),
    )
    age += dt
    if (age > 1.1 && marked && cover > 0) {
      const snowing = weather === 2
      const fadeFoot = snowing ? 9 : 2
      const fadePee = snowing ? 5 : 0
      const fadeMelt = snowing ? 6 : 0
      const fadeWet = snowing ? 18 : 11
      marked = false
      let changed = false
      for (let i = 0; i < pixels.length; i += 4) {
        let r = pixels[i],
          g = pixels[i + 1],
          b = pixels[i + 2],
          a = pixels[i + 3]
        if (r || g || b || a) {
          if (r && fadeFoot) {
            const floorR = Math.floor(b * 0.85)
            const nr = Math.max(floorR, r - fadeFoot)
            if (nr !== r) {
              pixels[i] = nr
              r = nr
              changed = true
            }
          }
          if (g && fadePee) {
            const ng = Math.max(0, g - fadePee)
            pixels[i + 1] = ng
            g = ng
            changed = true
          }
          if (b && fadeMelt) {
            const nb = Math.max(0, b - fadeMelt)
            pixels[i + 2] = nb
            b = nb
            changed = true
          }
          if (a) {
            const na = Math.max(0, a - fadeWet)
            pixels[i + 3] = na
            a = na
            changed = true
          }
          if (r || g || b || a) marked = true
        }
      }
      if (changed) {
        texture.update(pixels)
        dirty = false
        dMinX = dMinY = size
        dMaxX = dMaxY = -1
      }
      age = 0
    }
    travel += dist
    if (travel > 0.49 && dt) {
      travel = 0
      if (s.swimming) sound.burst(s.diving ? 210 : 860, 0.79, 0.24)
      else if (onSnow && cover > 0.15) {
        stamp(p.x, p.z, yaw)
        sound.burst(370, 0.33, 0.31)
        sound.burst(2350, 0.29, 0.15, 0.046, 0.04)
      } else {
        sound.burst(s.outdoors ? 465 : 192, 0.245, 0.21)
        sound.burst(860, 0.14, 0.037)
      }
    }
    flushDirty()
    return cover
  }
  function scoop(x: number, z: number) {
    const cx = Math.round((x + 12) * scale),
      cz = Math.round((z + 16) * scale)
    let peeSum = 0,
      wSum = 0
    for (let i = -5; i <= 5; i++) {
      const px = cx + i
      if (px < 0 || px >= size) continue
      for (let j = -5; j <= 5; j++) {
        const pz = cz + j
        if (pz < 0 || pz >= size) continue
        const w = Math.max(0, 1 - (i * i + j * j) / 25)
        if (w <= 0) continue
        const p = (pz * size + px) * 4
        pixels[p] = Math.max(pixels[p], 255 * w)
        if (cover > 0.06) {
          const g = pixels[p + 1]
          if (g > 0) {
            peeSum += (g / 255) * w
            const nextG = Math.max(0, Math.round(g * (1 - 0.55 * w)))
            pixels[p + 1] = nextG < 6 ? 0 : nextG
          }
          wSum += w
        }
      }
    }
    markRect(cx - 5, cz - 5, cx + 5, cz + 5)
    return wSum > 0 ? Math.min(1, (peeSum / wSum) * 1.35) : 0
  }
  /** Fast O(1) yellow-snow check at world (x, z) for scoop prompt & sampling. */
  function peeAt(x: number, z: number) {
    if (cover <= 0.06) return 0
    const cx = Math.round((x + 12) * scale),
      cz = Math.round((z + 16) * scale)
    let best = 0
    for (const [dx, dz] of [
      [0, 0],
      [-2, 0],
      [2, 0],
      [0, -2],
      [0, 2],
    ]) {
      const px = cx + dx,
        pz = cz + dz
      if (px < 0 || px >= size || pz < 0 || pz >= size) continue
      const g = pixels[(pz * size + px) * 4 + 1]
      if (g > best) best = g
    }
    return best / 255
  }
  return { texture, update, clear, paintPee, flushDirty, scoop, peeAt }
}
