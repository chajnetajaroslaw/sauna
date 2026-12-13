import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import type { Scene } from '@babylonjs/core/scene'
import type { Sound } from './audio'
import type { Config, Sauna } from './model'
import { clamp } from './model'
import type { V } from './geometry'

// A world-space compression field. Snow visibly accumulates over old prints.
export function trails(scene: Scene, sound: Sound) {
  const size = 768,
    scale = size / 24,
    pixels = new Uint8Array(size * size)
  const texture = RawTexture.CreateRTexture(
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
  function clear() {
    pixels.fill(0)
    texture.update(pixels)
    travel = age = 0
    marked = false
  }
  function stamp(x: number, z: number, yaw: number) {
    const sn = Math.sin(yaw),
      cs = Math.cos(yaw)
    const cx = Math.round((x + 12 + 0.106 * cs * foot) * scale)
    const cz = Math.round((z + 16 - 0.106 * sn * foot) * scale)
    for (let i = -6; i <= 6; i++)
      for (let j = -6; j <= 6; j++) {
        const u = (i * cs - j * sn) / 2.33,
          v = (i * sn + j * cs) / 5.16
        const d = Math.min(
          u * u + ((v - 0.26) / 0.73) ** 2,
          1.3 * u * u + ((v + 0.63) / 0.39) ** 2,
        )
        if (d < 1)
          pixels[(cz + j) * size + cx + i] = Math.min(255, 340 * (1 - d))
      }
    marked = true
    foot = -foot
    texture.update(pixels)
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
    if (age > 1 && marked && cover > 0) {
      const fade = weather === 2 ? 9 : 2
      marked = false
      for (let i = 0; i < pixels.length; i++)
        if (pixels[i]) {
          pixels[i] = Math.max(0, pixels[i] - fade)
          if (pixels[i]) marked = true
        }
      texture.update(pixels)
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
    return cover
  }
  return { texture, update, clear }
}
