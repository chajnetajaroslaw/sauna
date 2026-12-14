// Release on the expanding ring, tap the orbiting spark, then optionally
// catch the contracting ring on exhale. All cues share the scoring windows.
import { clamp } from './model.ts'

export type BreathMode = 'zen' | 'cold-shock' | 'heat' | 'nausea'
export type BreathPhase = 'idle' | 'inhale' | 'hold' | 'exhale' | 'done'
export type BreathGrade = '' | 'perfect' | 'good' | 'miss'

export type BreathEvents = {
  grade: BreathGrade
  gradeText: string
  chime: null | { hz: number; perfect: boolean; streak: number }
  cue: boolean
  exhaleStarted: boolean
  relief: {
    shock: number
    nausea: number
    distress: number
    clarity: number
  }
  completed: null | {
    score: number
    perfects: number
    maxStreak: number
    fact: string
  }
}

export type BreathSnapshot = {
  active: boolean
  mode: BreathMode
  phase: BreathPhase
  /** 0..1 progress of current phase. */
  progress: number
  /** 0..1 visual lung expansion ring radius. */
  ring: number
  /** Sweet-spot band [lo, hi] in 0..1 for the active QTE phase. */
  sweet: [number, number]
  /** Current breath round (1..totalRounds). */
  round: number
  totalRounds: number
  streak: number
  maxStreak: number
  score: number
  perfects: number
  lastGrade: BreathGrade
  lastGradeText: string
  /** Countdown (s) for grade popup animation. */
  gradeAge: number
  /** 0..1 calm camera breathing wave. */
  camBreath: number
  prompt: string
  coach: string
  bonusCaught: boolean
  inZone: boolean
  holdingInput: boolean
}

const noEvents = (): BreathEvents => ({
  grade: '',
  gradeText: '',
  chime: null,
  cue: false,
  exhaleStarted: false,
  relief: { shock: 0, nausea: 0, distress: 0, clarity: 0 },
  completed: null,
})

const MODE_COACH: Record<BreathMode, string> = {
  'cold-shock': 'Cold shock',
  heat: 'Steam',
  nausea: 'Steady stomach',
  zen: 'Calm',
}

export const INHALE_DUR = 2.65
export const HOLD_DUR = 1.65
export const EXHALE_DUR = 2.35
export const INHALE_SWEET: [number, number] = [0.74, 0.92]
export const HOLD_SWEET: [number, number] = [0.64, 0.86]
const gates: [number, number][] = [HOLD_SWEET, [0.7, 0.9], [0.5, 0.68]]
const exhaleBand: [number, number] = [0.29, 0.5]

// Pentatonic notes (Hz) so combos sound genuinely musical and soothing!
const PENTA = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25]

export class BreathingGame {
  active = false
  mode: BreathMode = 'zen'
  phase: BreathPhase = 'idle'
  progress = 0
  ring = 0
  round = 1
  totalRounds = 3
  streak = 0
  maxStreak = 0
  score = 0
  perfects = 0
  lastGrade: BreathGrade = ''
  lastGradeText = ''
  gradeAge = 9
  camBreath = 0
  private holding = false
  private get gate() {
    return gates[(this.round - 1) % gates.length]
  }
  private bonusTried = false
  private bonusCaught = false
  private holdResolved = false
  private inhaleStarted = false
  private doneTimer = 0
  private pendingEvents: BreathEvents = noEvents()

  start(mode: BreathMode = 'zen', rounds = 3) {
    this.active = true
    this.mode = mode
    this.camBreath = 0
    this.bonusCaught = this.bonusTried = false
    this.phase = 'inhale'
    this.progress = 0
    this.ring = 0
    this.round = 1
    this.totalRounds = Math.max(1, rounds)
    this.streak = 0
    this.maxStreak = 0
    this.score = 0
    this.perfects = 0
    this.lastGrade = ''
    this.lastGradeText = ''
    this.gradeAge = 9
    this.holding = false
    this.holdResolved = false
    this.inhaleStarted = false
    this.doneTimer = 0
    this.pendingEvents = noEvents()
  }

  stop() {
    this.active = false
    this.phase = 'idle'
    this.holding = false
    this.holdResolved = false
    this.inhaleStarted = false
    this.progress = 0
    this.camBreath = 0
  }

  /** Player presses Space or the QTE button. */
  pressDown() {
    if (!this.active) return
    if (this.phase === 'inhale') {
      this.holding = true
      this.inhaleStarted = true
    } else if (this.phase === 'hold' && !this.holdResolved) {
      this.holdResolved = true
      this.scoreWindow(this.progress, this.gate, 'hold')
      this.beginExhale()
    } else if (this.phase === 'exhale' && !this.bonusTried && this.progress > 0.18) {
      this.bonusTried = true
      if (this.ring >= exhaleBand[0] && this.ring <= exhaleBand[1]) {
        this.bonusCaught = true
        this.score += 75
        this.recordGrade('good', 'SOFT LANDING +75', this.pendingEvents)
        this.pendingEvents.chime = { hz: 659.25, perfect: true, streak: 1 }
      } else {
        this.lastGrade = ''
        this.lastGradeText = this.ring > exhaleBand[1] ? 'A little early' : 'A little late'
        this.gradeAge = 0
      }
    }
  }

  /** Player releases Space or the breathwork button. */
  pressUp() {
    if (!this.active) return
    const wasHolding = this.holding
    this.holding = false
    if (this.phase === 'inhale' && this.progress <= 0.14) this.progress = 0
    if (this.phase === 'inhale' && wasHolding && this.inhaleStarted && this.progress > 0.14) {
      this.scoreWindow(this.progress, INHALE_SWEET, 'inhale')
      this.phase = 'hold'
      this.progress = 0
      this.holdResolved = false
    }
  }

  step(dt: number): BreathEvents {
    const ev = this.pendingEvents
    this.pendingEvents = noEvents()
    if (!this.active || dt <= 0) {
      this.camBreath += (0 - this.camBreath) * Math.min(1, dt * 6)
      return ev
    }
    this.gradeAge += dt
    const prev = this.progress

    if (this.phase === 'inhale') {
      if (this.holding) {
        this.progress += dt / INHALE_DUR
        this.ring = clamp(this.progress)
        ev.cue = prev < INHALE_SWEET[0] && this.progress >= INHALE_SWEET[0]
        if (this.progress >= 1.04) {
          // Overheld past the sweet zone -> gentle miss & move into hold.
          this.holding = false
          this.recordGrade('miss', 'OVERHELD · ease off earlier', ev)
          this.phase = 'hold'
          this.progress = 0
          this.holdResolved = false
        }
      } else {
        // Gentle idle breathing ripple while waiting for player to hold inhale.
        this.ring = Math.max(0, this.ring - dt * 0.9)
      }
      this.camBreath += (this.ring - this.camBreath) * Math.min(1, dt * 8)
    } else if (this.phase === 'hold') {
      this.progress += dt / HOLD_DUR
      ev.cue = prev < this.gate[0] && this.progress >= this.gate[0]
      this.ring +=
        (0.95 + 0.025 * Math.sin(this.progress * Math.PI * 3) - this.ring) *
        (1 - Math.exp(-dt * 10))
      this.camBreath += (0.95 - this.camBreath) * Math.min(1, dt * 6)
      if (this.progress >= 1) {
        if (!this.holdResolved) {
          this.recordGrade('miss', 'MISSED CUE · tap on gold', ev)
        }
        this.beginExhale(ev)
      }
    } else if (this.phase === 'exhale') {
      this.progress += dt / EXHALE_DUR
      const before = this.ring
      this.ring = 0.5 + 0.5 * Math.cos(Math.PI * clamp(this.progress))
      ev.cue = !this.bonusTried && before > exhaleBand[1] && this.ring <= exhaleBand[1]
      this.camBreath += (this.ring - this.camBreath) * Math.min(1, dt * 6)
      if (this.progress >= 1) {
        if (this.round >= this.totalRounds) {
          this.phase = 'done'
          this.doneTimer = 2.4
          const fact = this.perfects + ' perfect · best streak ×' + this.maxStreak
          ev.completed = {
            score: this.score,
            perfects: this.perfects,
            maxStreak: this.maxStreak,
            fact,
          }
          if (this.score > 0) {
            ev.relief.shock += 0.22
            ev.relief.nausea += 0.14
            ev.relief.distress += 0.12
            ev.relief.clarity += 0.35
            ev.chime = {
              hz: PENTA[PENTA.length - 1],
              perfect: true,
              streak: Math.max(1, this.streak),
            }
          }
        } else {
          this.bonusCaught = this.bonusTried = false
          this.round++
          this.phase = 'inhale'
          this.progress = 0
          this.ring = 0
          this.inhaleStarted = false
          this.holding = false
          this.holdResolved = false
        }
      }
    } else if (this.phase === 'done') {
      this.doneTimer -= dt
      this.ring = Math.max(0, this.ring - dt * 2)
      this.camBreath += (0 - this.camBreath) * Math.min(1, dt * 5)
      if (this.doneTimer <= 0) {
        this.stop()
      }
    }

    return ev
  }

  snapshot(): BreathSnapshot {
    const sweet =
      this.phase === 'hold' ? this.gate : this.phase === 'exhale' ? exhaleBand : INHALE_SWEET
    const value = this.phase === 'hold' ? this.progress : this.ring
    const inZone = value >= sweet[0] && value <= sweet[1]
    let prompt = ''
    if (this.phase === 'inhale') {
      prompt = !this.holding
        ? 'Hold Space or left mouse'
        : inZone
          ? 'Release now!'
          : value > sweet[1]
            ? 'Release'
            : 'Release when the ring turns gold'
    } else if (this.phase === 'hold') {
      prompt = inZone ? 'Tap now!' : 'Tap Space or click on gold'
    } else if (this.phase === 'exhale') {
      prompt =
        this.bonusTried || value < sweet[0]
          ? 'Relax and let go'
          : inZone
            ? 'Tap now for +75'
            : 'Optional · tap on mint'
    } else if (this.phase === 'done') {
      prompt = this.perfects + ' perfect · best streak ×' + this.maxStreak
    }
    return {
      active: this.active,
      mode: this.mode,
      phase: this.phase,
      progress: clamp(this.progress),
      ring: clamp(this.ring),
      sweet,
      inZone,
      bonusCaught: this.bonusCaught,
      round: this.round,
      totalRounds: this.totalRounds,
      streak: this.streak,
      maxStreak: this.maxStreak,
      score: this.score,
      perfects: this.perfects,
      lastGrade: this.lastGrade,
      lastGradeText: this.lastGradeText,
      gradeAge: this.gradeAge,
      camBreath: this.camBreath,
      prompt,
      coach: MODE_COACH[this.mode],
      holdingInput: this.holding,
    }
  }

  private beginExhale(targetEv?: BreathEvents) {
    this.phase = 'exhale'
    this.progress = 0
    this.holding = false
    const ev = targetEv ?? this.pendingEvents
    ev.exhaleStarted = true
  }

  private scoreWindow(val: number, sweet: [number, number], kind: 'inhale' | 'hold') {
    const [lo, hi] = sweet
    const pad = 0.14
    if (val >= lo && val <= hi) {
      this.streak++
      this.maxStreak = Math.max(this.maxStreak, this.streak)
      this.perfects++
      this.score += 100 * this.streak
      this.recordGrade(
        'perfect',
        this.streak > 1 ? `PERFECT! ×${this.streak} FLOW` : 'PERFECT!',
        this.pendingEvents,
      )
    } else if (val >= lo - pad && val <= hi + pad) {
      this.streak++
      this.maxStreak = Math.max(this.maxStreak, this.streak)
      this.score += 60 * this.streak
      this.recordGrade('good', 'GOOD · SMOOTH', this.pendingEvents)
    } else {
      this.streak = 0
      const label =
        val < lo
          ? kind === 'inhale'
            ? 'TOO SHORT · breathe deeper'
            : 'TOO EARLY'
          : 'TOO LATE'
      this.recordGrade('miss', label, this.pendingEvents)
    }
  }

  private recordGrade(grade: BreathGrade, text: string, ev: BreathEvents) {
    if (grade === 'miss') this.streak = 0
    this.lastGrade = grade
    this.lastGradeText = text
    this.gradeAge = 0
    ev.grade = grade
    ev.gradeText = text
    const note = PENTA[Math.min(PENTA.length - 1, Math.max(0, this.streak - 1))]
    if (grade === 'perfect') {
      ev.chime = { hz: note, perfect: true, streak: this.streak }
      ev.relief.shock += 0.24
      ev.relief.nausea += 0.15
      ev.relief.distress += 0.12
      ev.relief.clarity += 0.25
    } else if (grade === 'good') {
      ev.chime = { hz: note * 0.94, perfect: false, streak: this.streak }
      ev.relief.shock += 0.13
      ev.relief.nausea += 0.08
      ev.relief.distress += 0.06
      ev.relief.clarity += 0.12
    } else {
      ev.chime = { hz: 196, perfect: false, streak: 0 }
    }
  }
}
