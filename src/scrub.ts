import type { StainField, StainWhere } from './stainfield.ts'

export const towelPad = { radius: 0.19, travel: 0.064, rate: 1.65, friction: 1.8 }
export type Contact = { x: number; z: number; y: number; where: StainWhere }

// Sweep at fixed intervals so a high frame rate doesn't round away light
// pressure. A short automatic stroke works even without moving the mouse.
export class ScrubStroke {
  private last?: Contact
  private carry = 0
  private time = 0
  private lifted = 0
  speed = 0
  offset = 0
  progress = 0
  readonly pad: typeof towelPad
  constructor(pad = towelPad) {
    this.pad = pad
  }

  sweep(field: StainField, hit: Contact, yaw: number, dt: number) {
    const { radius, travel, rate, friction } = this.pad
    let prev = this.last
    if (
      !prev ||
      prev.where !== hit.where ||
      Math.abs(prev.y - hit.y) > 0.12 ||
      Math.hypot(prev.x - hit.x, prev.z - hit.z) > radius * 2
    ) {
      this.last = prev = hit
      this.lifted = this.carry = this.time = this.speed = 0
    }
    const dx = hit.x - prev.x,
      dz = hit.z - prev.z
    const distance = Math.hypot(dx, dz)
    const velocity = Math.min(1.6, distance / Math.max(dt, 0.001))
    this.speed += (velocity - this.speed) * (1 - Math.exp(-dt * 16))
    const elapsed = this.carry + dt
    const duration = Math.floor(elapsed * 60 + 1e-8) / 60
    this.carry = elapsed - duration
    if (!duration) return 0
    const n = Math.max(Math.round(duration * 60), Math.ceil(distance / (radius * 0.33)))
    let removed = 0
    for (let i = 1; i <= n; i++) {
      this.time += duration / n
      this.offset = (travel * Math.sin(this.time * 12.5)) / (1 + this.speed)
      const x = prev.x + (dx * i) / n + Math.cos(yaw) * this.offset
      const z = prev.z + (dz * i) / n - Math.sin(yaw) * this.offset
      const pressure = Math.min(1, this.time * 8) * (rate + friction * this.speed)
      removed += field.scrub(hit.where, x, z, radius, (pressure * duration) / n, hit.y)
    }
    this.last = hit
    this.lifted += removed
    const remaining = field.patch(hit.where, hit.x, hit.z, radius - 0.04, hit.y)
    this.progress = this.lifted / Math.max(0.00001, this.lifted + remaining)
    return removed
  }
}
