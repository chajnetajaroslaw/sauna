// Coordinates are in metres. The window faces +Z. One definition drives
// construction, walking, interaction targets, water depth and the lights.
export const levels = [
  {
    name: 'Lake Inari',
    room: { width: 4.4, depth: 4, layout: 1, wood: 0 },
    stump: { x: 2.45, z: -6.8 },
    tub: { x: -2.35, z: -7.3 },
    creek: -6.8,
    seed: 351,
  },
  {
    name: 'Pine Lodge',
    room: { width: 6.4, depth: 6, layout: 2, wood: 1 },
    stump: { x: 4.7, z: -5.9 },
    tub: { x: -1.85, z: -8.7 },
    creek: -7.45,
    seed: 749,
  },
]
export type Level = (typeof levels)[number]
export function yard(index: number) {
  const level = levels[index]
  const { tub, stump } = level
  return {
    ...level,
    stove: { x: tub.x + 1.38, z: tub.z },
    table: { x: stump.x + 1.92, z: stump.z + 0.42 },
    stack: { x: stump.x, z: stump.z - 1.6 },
  }
}
export function channel(level: Level, z: number) {
  return level.creek + 0.55 * Math.sin(0.63 * z) + 0.27 * Math.cos(z * 0.93)
}
export const waterline = -0.42
export function ground(level: Level, x: number, z: number) {
  const bank = Math.abs(x - channel(level, z))
  const slope = Math.max(0, Math.min(1, (bank - 0.83) / 1.44))
  const edge = Math.max(0, Math.min(1, (4.5 - z) / 1.55))
  const ripple =
    0.046 * Math.sin(2.4 * x + z) * Math.cos(1.7 * z) +
    0.023 * Math.cos(x * 4.55 - z * 0.73)
  return (
    -2.9 +
    (2.81 + ripple) *
      Math.min(slope * slope * (3 - 2 * slope), edge * edge * (3 - 2 * edge))
  )
}
export function yardClear(
  level: ReturnType<typeof yard>,
  x: number,
  z: number,
) {
  const { stump, stack, tub, table, stove } = level
  return (
    Math.abs(x) < 10.3 &&
    z > -12.5 &&
    z < 3.12 &&
    Math.hypot(x - stump.x, z - stump.z) > 0.53 &&
    Math.hypot(x - tub.x, z - tub.z) > 1.24 &&
    !(Math.abs(x - stove.x) < 0.54 && Math.abs(z - stove.z) < 0.56) &&
    !(Math.abs(x - stack.x) < 1.26 && Math.abs(z - stack.z) < 0.63) &&
    !(Math.abs(x - table.x) < 0.95 && Math.abs(z - table.z) < 0.57)
  )
}
