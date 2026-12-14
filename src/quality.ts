// Time the actual render loop, including the cost of steam and the outdoor scene.
// A slow window drops detail quickly. A fast window must last longer, and a
// failed upgrade gets a cooldown to avoid cycling between two resolutions.
export class AdaptiveQuality {
  private elapsed = 0
  private frames = 0
  private cooldown = 0
  private warmup = 1

  sample(dt: number, level: number, scale: number) {
    if (dt <= 0 || !Number.isFinite(dt) || dt > 0.25) return
    this.cooldown = Math.max(0, this.cooldown - dt)
    if (this.warmup > 0) {
      this.warmup -= dt
      return
    }
    this.frames++
    this.elapsed += dt
    if (this.elapsed < 2) return
    const fps = this.frames / this.elapsed
    const tier = level === 0 && scale < 0.6 ? -1 : level
    let next = tier
    if (fps < (tier === 0 ? 27 : 39) && tier > -1) {
      next--
      this.cooldown = 35
    } else if (fps >= 55 && !this.cooldown && tier < 2) {
      if (this.elapsed < 5) return
      next++
    }
    this.elapsed = this.frames = 0
    if (tier === next) return
    this.warmup = 0.75
    return next
  }
}

export function graphicsPreset(tier: number) {
  const quality = Math.max(0, tier)
  return {
    quality,
    steamQuality: quality,
    outsideQuality: quality,
    renderScale: tier < 0 ? 0.5 : [0.65, 0.85, 1][quality],
  }
}
