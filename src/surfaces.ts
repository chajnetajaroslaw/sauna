import { dimensions, type Config, type Sauna } from './model.ts'
import { ground, waterline, yard } from './levels.ts'

/** What a ballistic parcel (pee, vomit, chips, blood) can land on. */
export type Surface =
  | ''
  | 'snow'
  | 'stones'
  | 'bucket'
  | 'water'
  | 'wood'
  | 'tubStove'
  | 'ground'

export type SurfaceHit = {
  /** '' means the parcel is still in free flight. */
  hit: Surface
  /** Height of the contact point (equals the query y when there is no hit). */
  y: number
  inCabin: boolean
}

/** Per-frame constants. Build once per step instead of once per parcel. */
export type SurfaceCtx = {
  w: number
  rear: number
  sx: number
  sz: number
  bx: number
  bz: number
  land: ReturnType<typeof yard>
  snowCover: number
}

export function surfaceCtx(c: Config, snowCover: number): SurfaceCtx {
  const { w, rear, sx, sz, bx, bz } = dimensions(c)
  return { w, rear, sx, sz, bx, bz, land: yard(c.level), snowCover }
}

/**
 * Classify where a point that moved from `prevY` to `y` ends up: oven stones,
 * water bucket, cabin walls and floor, tub stove, tub water, creek, snow or
 * bare ground. Shared by pee, vomit and (later) chopping debris. Pass a
 * `ctx` from `surfaceCtx()` when classifying many points in one frame.
 */
export function classifySurface(
  c: Config,
  _s: Sauna,
  x: number,
  y: number,
  z: number,
  prevY: number,
  snowCover: number,
  ctx: SurfaceCtx = surfaceCtx(c, snowCover),
): SurfaceHit {
  const { w, rear, sx, sz, bx, bz, land } = ctx
  const inCabin = Math.abs(x) <= w + 0.04 && z >= rear - 0.04 && z <= 2.04
  let hit: Surface = ''
  let hitY = y
  if (inCabin) {
    // 1. Sauna oven stones and hot stove body
    const distStove = Math.hypot(x - sx, z - sz)
    if (distStove < 0.49 && y <= 1.13 && prevY >= 0.72) {
      hit = 'stones'
      hitY = Math.max(y, 1.04)
    } else if (Math.abs(x - sx) < 0.46 && Math.abs(z - sz) < 0.44 && y <= 1.05) {
      hit = 'stones'
    } else if (
      // 2. Sauna water bucket
      Math.hypot(x - bx, z - bz) < 0.215 &&
      y <= 0.745 &&
      prevY >= 0.44
    ) {
      hit = 'bucket'
      hitY = 0.72
    } else if (
      // 3. Cabin walls
      Math.abs(x) >= w - 0.045 ||
      z <= rear + 0.045 ||
      z >= 1.96
    ) {
      hit = 'wood'
    } else if (y <= 0.03) {
      // 4. Sauna floor
      hit = 'wood'
      hitY = 0.03
    }
  } else {
    // Outdoors
    const onPorch = z < rear && z >= rear - 1.98 && Math.abs(x) < w + 0.21
    if (
      Math.abs(x - land.stove.x) < 0.36 &&
      Math.abs(z - land.stove.z) < 0.38 &&
      y <= 0.96
    ) {
      hit = 'tubStove'
    } else if (
      Math.hypot(x - land.tub.x, z - land.tub.z) < 0.96 &&
      y <= 0.87 &&
      prevY >= 0.7
    ) {
      hit = 'water'
      hitY = 0.86
    } else if (onPorch && y <= 0.025) {
      hit = 'wood'
      hitY = 0.025
    } else {
      const gy = ground(land, x, z)
      if (gy <= waterline + 0.02 && y <= waterline + 0.02) {
        hit = 'water'
        hitY = waterline + 0.01
      } else if (y <= gy + 0.018) {
        hit = snowCover > 0.08 ? 'snow' : 'ground'
        hitY = gy + 0.015
      }
    }
  }
  return { hit, y: hitY, inCabin }
}
