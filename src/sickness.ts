// Nausea and irritation from foul air, smoke, drink and heat. Pure (no Babylon):
// follows the Smoking / PeeSystem pattern of "step() returns typed events".
import { ingredient } from './infusions.ts'
import type { Config, Sauna } from './model.ts'

const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v))
const smooth = (x: number) => {
  const a = clamp(x)
  return a * a * (3 - 2 * a)
}

export type SickEvents = {
  /** Start of a coughing fit. */
  cough: null | { heavy: boolean; barks: number }
  /** Each bark inside a fit (including the first). */
  coughBark: boolean
  /** Warning phase begins (retching, camera dips). */
  gagStarted: boolean
  gagCancelled: boolean
  /** Fire the fluid system. */
  vomit: null | { power: number }
  queasyChanged: boolean
}
const noEvents = (): SickEvents => ({
  cough: null,
  coughBark: false,
  gagStarted: false,
  gagCancelled: false,
  vomit: null,
  queasyChanged: false,
})

export type SickInputs = {
  headY: number
  outdoors: boolean
  /** True while something else owns the player (door pass, menus). */
  suppress?: boolean
  /** From Smoking.holdDanger. */
  holdDanger?: number
  /** Swimming or diving: no vomiting. */
  diving?: boolean
}
/** Multiplier on all inputs for sicknessSens 0..3 (Tough, Normal, Delicate, Very delicate). */
export const SENS = [0.5, 1, 1.5, 2.2]
export const GAG_TIME = 1.6
export const SAFE_START = 20

export class SickSystem {
  nausea = 0
  irritation = 0
  coughPulse = 0
  /** Seconds left in the warning phase, 0 = none. */
  gag = 0
  vomitCooldown = 0
  immunity = 0
  /** What the player is mostly reacting to, for HUD chips. */
  cause: '' | 'smell' | 'smoke' | 'drink' | 'heat' | 'food' = ''
  queasy = false
  clock = 0
  private fitTimer = -1
  private barksLeft = 0
  private barkTimer = 0
  private warnTimer = 7
  private gagVomits = false
  private gagForce = 1
  private wasDoorOpen = false
  private rand: () => number
  constructor(rand: () => number = Math.random) {
    this.rand = rand
  }

  reset() {
    this.nausea = this.irritation = this.coughPulse = this.gag = 0
    this.vomitCooldown = this.immunity = 0
    this.fitTimer = -1
    this.barksLeft = this.barkTimer = 0
    this.warnTimer = 7
    this.gagVomits = false
    this.queasy = false
    this.cause = ''
    this.clock = 0
  }

  /** Try to swallow it down while retching (sicknessMode 2). Returns success. */
  fightDown(c: Config) {
    if (c.sicknessMode < 2 || this.gag <= 0) return false
    if (this.rand() < 0.55) {
      this.gag = 0
      this.gagVomits = false
      this.nausea = Math.max(0, this.nausea - 0.12)
      return true
    }
    this.gagForce = 2
    this.gagVomits = true
    return false
  }

  /**
   * Relieve nausea during manual puking. Each heave drops nausea sharply,
   * cancels any pending gag warning, trims a little alcohol/fullness, and
   * grants brief post-puke relief immunity. Returns total nausea dropped.
   */
  relieveByPuke(dt: number, heaveStarted: boolean, heaving: boolean, s: Sauna): number {
    const before = this.nausea
    if (this.gag > 0) {
      this.gag = 0
      this.gagVomits = false
      this.gagForce = 1
    }
    if (heaveStarted) {
      this.nausea = Math.max(0, this.nausea - 0.28)
      s.alcohol = Math.max(0, s.alcohol - 0.04)
      s.appetite.fullness = Math.max(0, s.appetite.fullness - 0.08)
      this.immunity = Math.max(this.immunity, 12)
      this.vomitCooldown = Math.max(this.vomitCooldown, 15)
    }
    if (heaving && dt > 0) {
      this.nausea = Math.max(0, this.nausea - dt * 0.22)
    }
    if (this.nausea < 0.25) this.queasy = false
    if (this.nausea < 0.01 && this.irritation < 0.01) this.cause = ''
    return Math.max(0, before - this.nausea)
  }

  /** Per-second pressure from each source, exposed for tests, HUD and Air Analyzer. */
  inputs(c: Config, s: Sauna, p: SickInputs) {
    // Aromas only hang in the cabin air.
    const exp = p.outdoors || c.immuneAir ? {} : s.smellAt(p.headY)
    const noSmoke = c.immuneSmoke || c.immuneAir
    let U = 0,
      I = 0,
      over = 0
    for (const [id, e] of Object.entries(exp)) {
      if (noSmoke && id === 'smoke') continue
      const ing = ingredient(id)
      if (!ing) continue
      U += e * Math.max(0, -ing.valence) * ing.nauseant
      I += e * ing.irritant
      over += Math.max(0, e / ing.pungency - 1)
    }
    U += 0.6 * over
    const smokeVal = noSmoke ? 0 : Math.min(1, s.smoke)
    const holdVal = noSmoke ? 0 : (p.holdDanger ?? 0)
    const airDistress = c.airRisk && !c.immuneAir ? 0.8 * s.distress : 0
    I += 0.9 * smokeVal + 0.4 * holdVal + airDistress
    const A = smooth((s.alcohol - 0.6) / 0.4) * 0.5
    const H = clamp((s.air - 68) / 25) * clamp(s.bodyHeat - 0.7)
    const F = s.appetite.poison ? 1 : 0
    return { U, I, A, H, F, smoke: smokeVal }
  }

  step(dt: number, c: Config, s: Sauna, p: SickInputs): SickEvents {
    const ev = noEvents()
    if (c.sicknessMode === 0 || dt <= 0) {
      if (c.sicknessMode === 0) this.reset()
      return ev
    }
    if (s.paused) return ev
    this.clock += dt
    const sens = SENS[c.sicknessSens] ?? 1
    const inp = this.inputs(c, s, p)
    const blocked = !!p.suppress || s.incapacitated || !!p.diving

    // Nausea
    const doorOrVent = s.doorOpen || c.vent > 0.7
    const recover =
      0.03 +
      0.05 * Number(p.outdoors) +
      0.06 * Number(doorOrVent) +
      0.05 * Number(s.kneeling || s.lowSeat)
    const rise =
      sens *
      (0.2 * Math.pow(inp.U, 1.15) +
        0.1 * inp.smoke +
        0.07 * inp.F +
        0.05 * inp.A * (1 + inp.H) +
        0.02 * inp.H)
    const sources: [SickSystem['cause'], number][] = [
      ['smell', 0.2 * Math.pow(inp.U, 1.15)],
      ['smoke', 0.1 * inp.smoke],
      ['food', 0.07 * inp.F],
      ['drink', 0.05 * inp.A * (1 + inp.H)],
      ['heat', 0.02 * inp.H],
    ]
    this.cause = sources.sort((a, b) => b[1] - a[1])[0][1] > 0.002 ? sources[0][0] : this.cause
    this.nausea = clamp(
      this.nausea + dt * ((this.immunity > 0 ? 0.3 : 1) * rise - recover),
    )
    // Irritation
    const fresh = s.doorOpen ? 1 : c.vent * 0.6
    this.irritation = clamp(
      this.irritation + dt * (sens * 0.35 * inp.I - (0.12 + 0.1 * Number(p.outdoors) + 0.1 * fresh)),
    )
    this.vomitCooldown = Math.max(0, this.vomitCooldown - dt)
    this.immunity = Math.max(0, this.immunity - dt)
    this.coughPulse = Math.max(0, this.coughPulse - dt * 6)
    if (this.nausea < 0.01 && this.irritation < 0.01 && !this.gag) this.cause = ''

    const q = this.queasy ? this.nausea >= 0.25 : this.nausea >= 0.3
    if (q !== this.queasy) {
      this.queasy = q
      ev.queasyChanged = true
    }

    // Coughing fits
    if (this.barksLeft > 0) {
      this.barkTimer -= dt
      if (this.barkTimer <= 0) {
        this.barksLeft--
        this.barkTimer = 0.28
        this.bark(ev)
      }
    } else if (this.irritation > 0.25 && !blocked) {
      if (this.fitTimer < 0)
        this.fitTimer =
          (1.8 + (9 - 1.8) * (1 - Math.pow(this.irritation, 0.8))) *
          (0.7 + 0.6 * this.rand())
      this.fitTimer -= dt
      if (this.fitTimer <= 0) {
        this.fitTimer = -1
        const barks = 1 + Math.floor(this.rand() * (this.irritation > 0.5 ? 3 : 2))
        ev.cough = { heavy: this.irritation > 0.65, barks }
        this.barksLeft = barks - 1
        this.barkTimer = 0.28
        this.bark(ev)
      }
    } else if (this.irritation <= 0.25) this.fitTimer = -1

    // Gagging and vomiting
    const door = s.doorOpen
    if (this.gag > 0) {
      if (p.outdoors || (door && !this.wasDoorOpen)) {
        this.gag = 0
        this.gagVomits = false
        this.nausea = Math.max(0, this.nausea - 0.15)
        ev.gagCancelled = true
      } else {
        this.gag -= dt
        if (this.gag <= 0) {
          this.gag = 0
          if (this.gagVomits && c.sicknessMode >= 2) {
            ev.vomit = { power: clamp(0.4 + 0.6 * this.nausea) * (this.gagForce > 1 ? 1.25 : 1) }
            this.nausea = 0.25
            s.alcohol = Math.max(0, s.alcohol - 0.12)
            s.appetite.fullness = Math.max(0, s.appetite.fullness - 0.25)
            this.vomitCooldown = 45
            this.immunity = 25
            this.queasy = true
          } else this.nausea = Math.max(0, this.nausea - 0.06)
          this.gagVomits = false
          this.gagForce = 1
          this.warnTimer = 6 + 4 * this.rand()
        }
      }
    } else if (!blocked && this.nausea >= 0.6) {
      const willVomit =
        c.sicknessMode >= 2 &&
        this.clock > SAFE_START &&
        this.vomitCooldown <= 0 &&
        this.nausea >= 0.85 &&
        (this.nausea >= 1 || this.rand() < 0.25 * dt)
      this.warnTimer -= dt
      if (willVomit || this.warnTimer <= 0) {
        this.gag = GAG_TIME
        this.gagVomits = willVomit
        this.gagForce = 1
        this.warnTimer = 6 + 4 * this.rand()
        ev.gagStarted = true
      }
    }
    this.wasDoorOpen = door
    return ev
  }

  private bark(ev: SickEvents) {
    ev.coughBark = true
    this.coughPulse = 1
    this.irritation = Math.max(0, this.irritation - 0.02)
  }
}
