const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v))

export const Z_MOUTH = -0.04
export const Z_FILTER_END = -0.006
export const Z_ROD_MAX = 0.084
export const CIG_RADIUS = 0.0052

export type SmokeEvents = {
  lit: boolean
  crackle: number
  exhalePuff: number
  exhaleWhoosh: boolean
  ring: { size: number; combo: number } | null
  coughBurst: boolean
  coughStarted: boolean
  coughReason: 'hold' | 'drag' | 'filter' | ''
  ashDrop: number
  ashFlickSound: boolean
  tipWisp: boolean
  filterReached: boolean
  snapLaunch: number | null
}

function emptyEvents(): SmokeEvents {
  return {
    lit: false,
    crackle: 0,
    exhalePuff: 0,
    exhaleWhoosh: false,
    ring: null,
    coughBurst: false,
    coughStarted: false,
    coughReason: '',
    ashDrop: 0,
    ashFlickSound: false,
    tipWisp: false,
    filterReached: false,
    snapLaunch: null,
  }
}

export class Smoking {
  active = false
  lit = false
  lightAge = 10
  burn = 0
  ash = 0
  cherry = 0
  lung = 0
  holdTime = 0
  inhaleHeld = false
  exhaleHeld = false
  inhaleDuration = 0
  autoPuff = 0
  autoRing = false
  autoExhale = 0
  coughing = 0
  coughPulse = 0
  coughNext = 0
  buzz = 0
  ringCombo = 0
  ringComboTimer = 0
  ringAnim = 0
  flickAshAnim = 0
  throwCharge = -1
  throwSnapAnim = 0
  inhalePose = 0
  exhalePose = 0
  private sidestreamAcc = 0
  private exhaleAcc = 0
  private crackleAcc = 0
  private exhaleAudioCd = 0
  private filterNotified = false
  private ashSeed = 1
  private pendingRing: { size: number; combo: number } | null = null
  private pendingAshDrop = 0
  private pendingAshFlickSound = false
  private pendingSnap: number | null = null
  private pendingLightSound = false

  get finished() {
    return this.burn >= 0.995
  }

  get holdDanger() {
    if (this.lung < 0.16 || this.coughing > 0) return 0
    return clamp((this.holdTime - 1.9) / 1.95)
  }

  get inhaling() {
    return (
      this.active &&
      this.lit &&
      this.coughing <= 0 &&
      this.throwCharge < 0 &&
      !this.finished &&
      (this.inhaleHeld || this.autoPuff > 0)
    )
  }

  get exhaling() {
    return (
      this.active &&
      this.coughing <= 0 &&
      this.lung > 0.005 &&
      !this.inhaling &&
      (this.exhaleHeld || this.autoExhale > 0)
    )
  }

  get ashReady() {
    return this.active && this.lit && this.ash >= 0.18
  }

  pickup() {
    this.active = true
    this.lit = false
    this.lightAge = 10
    this.burn = 0
    this.ash = 0
    this.cherry = 0
    this.lung = 0
    this.holdTime = 0
    this.inhaleHeld = false
    this.exhaleHeld = false
    this.inhaleDuration = 0
    this.autoPuff = 0
    this.autoRing = false
    this.autoExhale = 0
    this.coughing = 0
    this.coughPulse = 0
    this.coughNext = 0
    this.ringCombo = 0
    this.ringComboTimer = 0
    this.ringAnim = 0
    this.flickAshAnim = 0
    this.throwCharge = -1
    this.throwSnapAnim = 0
    this.inhalePose = 0
    this.exhalePose = 0
    this.sidestreamAcc = 0
    this.exhaleAcc = 0
    this.crackleAcc = 0
    this.exhaleAudioCd = 0
    this.filterNotified = false
    this.pendingRing = null
    this.pendingAshDrop = 0
    this.pendingAshFlickSound = false
    this.pendingSnap = null
    this.pendingLightSound = false
    this.ashSeed = (this.ashSeed * 1664525 + 1013904223) >>> 0
  }

  /** Explicitly light an unlit cigarette using matches or a hot stove. */
  light(): boolean {
    if (!this.active || this.lit || this.finished) return false
    this.lit = true
    this.lightAge = 0
    this.burn = Math.max(this.burn, 0.02)
    this.ash = Math.max(this.ash, 0.04)
    this.cherry = 0.68
    this.pendingLightSound = true
    return true
  }

  clear() {
    this.active = false
    this.lit = false
    this.inhaleHeld = false
    this.exhaleHeld = false
    this.autoPuff = 0
    this.autoRing = false
    this.autoExhale = 0
    this.throwCharge = -1
    this.pendingRing = null
    this.pendingAshDrop = 0
    this.pendingAshFlickSound = false
    this.pendingSnap = null
    this.pendingLightSound = false
  }

  extinguish() {
    this.lit = false
    this.cherry = 0
    this.inhaleHeld = false
    this.autoPuff = 0
    this.autoRing = false
  }

  setInhale(down: boolean) {
    if (!this.active) return
    if (down) {
      if (this.throwCharge >= 0) return
      if (this.finished) {
        this.inhaleHeld = false
        if (this.coughing <= 0) this.startCough('filter', 0.85)
        return
      }
      if (!this.lit) return
      if (this.coughing > 0) return
      this.autoPuff = 0
      this.autoExhale = 0
      this.autoRing = false
      this.exhaleHeld = false
      this.inhaleHeld = true
    } else {
      this.inhaleHeld = false
    }
  }

  setExhale(down: boolean) {
    if (!this.active) return
    if (down) {
      if (this.coughing > 0) return
      this.inhaleHeld = false
      this.autoPuff = 0
      this.autoRing = false
      this.autoExhale = 0
      this.exhaleHeld = true
    } else {
      this.exhaleHeld = false
    }
  }

  /** Quick-tap puff (compatible with E/click taps and tests). */
  quickPuff() {
    if (!this.active || this.coughing > 0 || this.throwCharge >= 0) return
    if (this.finished) {
      this.startCough('filter', 0.85)
      return
    }
    if (!this.lit) return
    if (this.lung > 0.25 && !this.inhaleHeld) {
      // Quick exhale if already holding a lungful.
      this.autoExhale = 1.25
      return
    }
    this.autoPuff = 0.55
    this.autoRing = false
    this.autoExhale = 0
  }

  /** Pop a smoke ring from held smoke, or quick-drag then ring if empty. */
  blowRing(): boolean {
    if (!this.active || this.coughing > 0 || this.throwCharge >= 0) return false
    if (this.lung >= 0.12) {
      this.popRingNow()
      return true
    }
    if (!this.lit) return false
    if (this.finished) {
      this.startCough('filter', 0.85)
      return false
    }
    // Empty lungs: quick stylish draw then pop a crisp smoke ring.
    this.autoPuff = 0.58
    this.autoRing = true
    this.autoExhale = 0
    return true
  }

  private popRingNow() {
    const cost = Math.min(this.lung, 0.23)
    this.lung = Math.max(0, this.lung - cost)
    // Popping a ring relieves hold pressure slightly so chains feel fun!
    this.holdTime = Math.max(0, this.holdTime - 0.65)
    this.ringCombo = this.ringComboTimer > 0 ? this.ringCombo + 1 : 1
    this.ringComboTimer = 2.6
    this.ringAnim = 1
    this.exhalePose = Math.max(this.exhalePose, 0.7)
    this.buzz = clamp(this.buzz + 0.14)
    const size = 0.85 + clamp(cost / 0.23) * 0.35 + Math.min(this.ringCombo - 1, 4) * 0.08
    this.pendingRing = { size, combo: this.ringCombo }
  }

  flickAsh(): boolean {
    if (!this.active || this.flickAshAnim > 0.35 || this.throwCharge >= 0)
      return false
    this.flickAshAnim = 1
    this.pendingAshFlickSound = true
    if (this.ash > 0.08) {
      this.pendingAshDrop = Math.max(this.pendingAshDrop, this.ash)
      this.ash = 0.03
      return true
    }
    return false
  }

  startThrowCharge() {
    if (!this.active || this.throwCharge >= 0) return
    this.inhaleHeld = false
    this.exhaleHeld = false
    this.autoPuff = 0
    this.autoRing = false
    this.throwCharge = 0
  }

  releaseThrowCharge(): number | null {
    if (!this.active || this.throwCharge < 0) return null
    const charge = clamp(this.throwCharge)
    this.throwCharge = -1
    this.throwSnapAnim = 1
    this.pendingSnap = charge
    return charge
  }

  private pendingCoughReason: SmokeEvents['coughReason'] = ''
  private pendingCoughStart = false

  private startCough(
    reason: 'hold' | 'drag' | 'filter',
    duration: number,
  ) {
    this.coughing = duration
    this.coughNext = 0
    this.inhaleHeld = false
    this.exhaleHeld = false
    this.autoPuff = 0
    this.autoRing = false
    this.autoExhale = 0
    this.inhaleDuration = 0
    this.pendingCoughStart = true
    this.pendingCoughReason = reason
    if (this.ash > 0.22) {
      this.pendingAshDrop = Math.max(this.pendingAshDrop, this.ash * 0.85)
      this.ash *= 0.15
    }
  }

  step(dt: number, immune = false): SmokeEvents {
    const ev = emptyEvents()
    if (this.pendingSnap !== null) {
      ev.snapLaunch = this.pendingSnap
      this.pendingSnap = null
    }
    if (this.pendingLightSound) {
      ev.lit = true
      this.pendingLightSound = false
    }
    if (this.pendingAshFlickSound) {
      ev.ashFlickSound = true
      this.pendingAshFlickSound = false
    }
    if (this.pendingAshDrop > 0) {
      ev.ashDrop = this.pendingAshDrop
      this.pendingAshDrop = 0
    }
    if (this.pendingRing) {
      ev.ring = this.pendingRing
      this.pendingRing = null
    }
    if (this.pendingCoughStart) {
      ev.coughStarted = true
      ev.coughReason = this.pendingCoughReason
      this.pendingCoughStart = false
      this.pendingCoughReason = ''
    }

    this.throwSnapAnim = Math.max(0, this.throwSnapAnim - dt * 2.8)
    this.ringAnim = Math.max(0, this.ringAnim - dt * 3.4)
    this.flickAshAnim = Math.max(0, this.flickAshAnim - dt * 2.9)
    this.coughPulse = Math.max(0, this.coughPulse - dt * 5.2)
    this.buzz = Math.max(0, this.buzz - dt * 0.24)
    this.exhaleAudioCd = Math.max(0, this.exhaleAudioCd - dt)
    if (this.ringComboTimer > 0) {
      this.ringComboTimer = Math.max(0, this.ringComboTimer - dt)
      if (this.ringComboTimer <= 0) this.ringCombo = 0
    }

    if (!this.active) {
      // Allow lingering cough / lung exhale to settle if user threw cig mid-lungful.
      if (this.coughing > 0) {
        this.coughing = Math.max(0, this.coughing - dt)
        this.coughNext -= dt
        if (this.coughNext <= 0) {
          this.coughNext = 0.34 + (this.lung > 0.3 ? 0.04 : 0.1)
          this.coughPulse = 1
          ev.coughBurst = true
          this.lung = Math.max(0, this.lung - 0.36)
        }
      } else if (this.lung > 0.01) {
        const drain = Math.min(this.lung, dt * 0.55)
        this.lung -= drain
        this.exhaleAcc += dt
        if (this.exhaleAcc >= 0.065) {
          this.exhaleAcc = 0
          ev.exhalePuff = 0.55
        }
      }
      return ev
    }

    // Advance lit clock (no auto-lighting; must be lit via matches or a hot stove).
    if (this.lit) {
      this.lightAge = Math.min(10, this.lightAge + dt)
    }

    // Charge throw if holding Q.
    if (this.throwCharge >= 0) {
      this.throwCharge = clamp(this.throwCharge + dt * 1.55)
    }

    // Auto-puff progression (quick E tap or R ring when empty).
    if (this.autoPuff > 0) {
      this.autoPuff = Math.max(0, this.autoPuff - dt)
      if (this.autoPuff <= 0) {
        if (this.autoRing) {
          this.autoRing = false
          if (this.lung >= 0.1) {
            this.popRingNow()
            if (this.pendingRing) {
              ev.ring = this.pendingRing
              this.pendingRing = null
            }
          }
        } else if (this.lung > 0.08) {
          this.autoExhale = 1.15
        }
      }
    }

    const drawing = this.inhaling
    const blowing = this.exhaling

    // Pose blending for smooth realistic hand animations.
    const inhaleGoal = drawing ? 1 : 0
    this.inhalePose +=
      (inhaleGoal - this.inhalePose) * (1 - Math.exp(-dt * (drawing ? 10 : 7.5)))
    const exhaleGoal = blowing || this.ringAnim > 0.1 ? 1 : 0
    this.exhalePose +=
      (exhaleGoal - this.exhalePose) * (1 - Math.exp(-dt * 8))

    // Burning & cherry heat simulation.
    if (this.lit && !this.finished) {
      const burnRate = drawing ? 0.056 : 0.0052
      const deltaBurn = Math.min(1 - this.burn, burnRate * dt)
      this.burn += deltaBurn
      this.ash = clamp(this.ash + deltaBurn * 3.5)

      const targetCherry = drawing
        ? 0.92 + 0.08 * Math.sin(this.lightAge * 19)
        : 0.26 + 0.05 * Math.sin(this.lightAge * 3.2)
      const heatRate = drawing ? 6.5 : 2.1
      this.cherry += (targetCherry - this.cherry) * (1 - Math.exp(-dt * heatRate))

      // Naturally shed ash if it gets very long.
      if (this.ash >= 0.94) {
        ev.ashDrop = Math.max(ev.ashDrop, this.ash * 0.72)
        this.ash *= 0.22
      }

      // Continuous sidestream wisp from the glowing tip.
      this.sidestreamAcc += dt * (drawing ? 0.45 : 1.0)
      if (this.sidestreamAcc >= 0.095) {
        this.sidestreamAcc = 0
        ev.tipWisp = true
      }

      if (this.finished && !this.filterNotified) {
        this.filterNotified = true
        ev.filterReached = true
        this.inhaleHeld = false
        this.autoPuff = 0
        this.lit = false
      }
    } else {
      this.cherry *= Math.exp(-dt * 3.2)
    }

    // Inhale physics: fill lungs, tobacco crackle, over-drag cough check.
    if (drawing) {
      this.inhaleDuration += dt
      this.lung = clamp(this.lung + dt * 0.52)
      this.holdTime = Math.max(0, this.holdTime + dt * 0.18)
      this.crackleAcc += dt
      if (this.crackleAcc >= 0.085) {
        this.crackleAcc = 0
        ev.crackle = 0.5 + 0.5 * this.cherry
      }
      // Over-inhaling past full lungs triggers a harsh drag cough (unless immune to smoke).
      if (!immune && this.lung >= 0.995 && this.inhaleDuration > 2.55) {
        this.startCough('drag', 1.9)
        ev.coughStarted = true
        ev.coughReason = 'drag'
        this.pendingCoughStart = false
        this.pendingCoughReason = ''
      }
    } else {
      this.inhaleDuration = Math.max(0, this.inhaleDuration - dt * 2.4)
    }

    // Holding smoke in lungs: tension builds -> cough if held too long!
    if (this.coughing > 0) {
      this.coughing = Math.max(0, this.coughing - dt)
      this.coughNext -= dt
      if (this.coughNext <= 0) {
        this.coughNext = 0.31 + (this.lung > 0.25 ? 0.03 : 0.12)
        this.coughPulse = 1
        ev.coughBurst = true
        this.lung = Math.max(0, this.lung - 0.34)
      }
      if (this.coughing <= 0) {
        this.holdTime = 0
      }
    } else if (blowing) {
      const rate = this.exhaleHeld ? 0.58 : 0.72
      const used = Math.min(this.lung, rate * dt)
      this.lung = Math.max(0, this.lung - used)
      this.holdTime = Math.max(0, this.holdTime - dt * 2.2)
      this.buzz = clamp(this.buzz + dt * 0.35)
      if (this.autoExhale > 0) {
        this.autoExhale = Math.max(0, this.autoExhale - dt)
      }
      if (this.exhaleAudioCd <= 0) {
        ev.exhaleWhoosh = true
        this.exhaleAudioCd = 0.42
      }
      this.exhaleAcc += dt
      if (this.exhaleAcc >= 0.052) {
        this.exhaleAcc = 0
        ev.exhalePuff = 0.45 + 0.55 * clamp(this.lung + 0.25)
      }
      if (this.lung <= 0.005) {
        this.lung = 0
        this.holdTime = 0
        this.autoExhale = 0
      }
    } else if (this.lung > 0.16 && !drawing) {
      // Holding breath with smoke in lungs!
      const speed = 1 + (this.lung > 0.75 ? 0.28 : 0)
      this.holdTime += dt * speed
      if (!immune && this.holdTime >= 3.85) {
        this.startCough('hold', 1.65 + this.lung * 0.95)
        ev.coughStarted = true
        ev.coughReason = 'hold'
        this.pendingCoughStart = false
        this.pendingCoughReason = ''
      }
    } else if (this.lung <= 0.16) {
      this.holdTime = Math.max(0, this.holdTime - dt * 1.8)
    }

    return ev
  }
}
