// Independent of the one-shot item animations. Hold through a turn to keep
// momentum, or tap to get a single stroke with a short follow-through.
const tau = Math.PI * 2
export class AirStroke {
  private waveHeld = false
  private spinHeld = false
  private follow = 0
  private untilPush = 0
  power = 0
  spin = 0
  phase = 0
  turn = 0
  spinning = false

  start(kind: 'wave' | 'spin', tap = false) {
    const first = !this.waveHeld && !this.spinHeld && this.follow <= 0
    if (!tap) {
      if (kind === 'wave') this.waveHeld = true
      else this.spinHeld = true
    }
    this.spinning = this.spinHeld || kind === 'spin'
    this.follow = this.spinning ? 0.53 : 0.55
    return first && this.untilPush <= 0
  }
  release(kind: 'wave' | 'spin') {
    if (kind === 'wave') this.waveHeld = false
    else this.spinHeld = false
  }
  reset() {
    this.waveHeld = this.spinHeld = this.spinning = false
    this.follow = this.untilPush = this.power = this.spin = this.phase = this.turn = 0
  }

  step(dt: number, fan: boolean) {
    if (this.spinHeld || this.waveHeld) this.spinning = this.spinHeld
    const active = this.waveHeld || this.spinHeld || this.follow > 0
    this.follow = Math.max(0, this.follow - dt)
    const rate = this.spinning ? 1.84 : fan ? 1.65 : 1.29
    this.power += (Number(active) - this.power) * (1 - Math.exp(-dt * (active ? 14 : 9)))
    this.spin += (Number(this.spinning) - this.spin) * (1 - Math.exp(-dt * 12))
    this.phase = (this.phase + tau * rate * dt) % tau
    if (active && this.spinning) {
      this.turn = (this.turn + tau * rate * dt * this.power) % tau
    } else {
      // Finish toward the resting angle without rewinding full revolutions.
      if (this.turn > Math.PI) this.turn -= tau
      this.turn *= Math.exp(-dt * 9)
    }
    if (!active && this.power < 0.001) this.reset()
    if (!active) return false
    if (this.untilPush <= 0) this.untilPush = 1
    this.untilPush -= dt * rate
    if (this.untilPush > 0) return false
    this.untilPush += 1
    return true
  }
}
