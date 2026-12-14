// Playful, educative rhythmic QTE breathing minigame (pure, no DOM/Babylon).
// 3-breath guided cycle:
//   1. INHALE  — hold Space / N / button to bloom the ring into the golden sweet zone, release to lock!
//   2. HOLD    — orbiting QTE spark sweeps to the golden gate; tap Space right inside the gate!
//   3. EXHALE  — serene release wave with breath mist, chimes & real physiological benefits!
import { clamp } from './model.ts'

export type BreathMode = 'zen' | 'cold-shock' | 'heat' | 'nausea'
export type BreathPhase = 'idle' | 'inhale' | 'hold' | 'exhale' | 'done'
export type BreathGrade = '' | 'perfect' | 'good' | 'miss'

export type BreathEvents = {
  grade: BreathGrade
  gradeText: string
  chime: null | { hz: number; perfect: boolean; streak: number }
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
  holdingInput: boolean
}

const noEvents = (): BreathEvents => ({
  grade: '',
  gradeText: '',
  chime: null,
  exhaleStarted: false,
  relief: { shock: 0, nausea: 0, distress: 0, clarity: 0 },
  completed: null,
})

const MODE_COACH: Record<BreathMode, string> = {
  'cold-shock': 'Cold shock reflex! Slow exhales calm your heart and turn shiver into warm glow.',
  heat: 'Sauna steam rhythm — steady inhales ease heat load and keep your head clear.',
  nausea: 'Settle your stomach — deep belly breaths quiet the gag reflex naturally.',
  zen: 'Nordic sauna breathwork — hit the golden zones to build a Flow streak!',
}

const MODE_FACTS: Record<BreathMode, string> = {
  'cold-shock': 'Science: Extending your exhale lowers heart rate via the vagus nerve in seconds!',
  heat: 'Science: Steady nasal-style breathing cuts hyperventilation during intense löyly.',
  nausea: 'Science: Diaphragmatic breathing eases vagal nausea signals and relaxes the gut.',
  zen: 'Sauna wisdom: 3 slow breaths between pours deepens relaxation and heat tolerance.',
}

export const INHALE_DUR = 2.65
export const HOLD_DUR = 1.65
export const EXHALE_DUR = 2.35
export const INHALE_SWEET: [number, number] = [0.74, 0.92]
export const HOLD_SWEET: [number, number] = [0.64, 0.86]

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
  private holdResolved = false
  private inhaleStarted = false
  private doneTimer = 0
  private pendingEvents: BreathEvents = noEvents()

  start(mode: BreathMode = 'zen', rounds = 3) {
    this.active = true
    this.mode = mode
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

  /** Player presses Space / N / QTE button. */
  pressDown() {
    if (!this.active) return
    if (this.phase === 'inhale') {
      this.holding = true
      this.inhaleStarted = true
    } else if (this.phase === 'hold' && !this.holdResolved) {
      this.holdResolved = true
      this.scoreWindow(this.progress, HOLD_SWEET, 'hold')
      this.beginExhale()
    }
  }

  /** Player releases Space / N / QTE button. */
  pressUp() {
    if (!this.active) return
    const wasHolding = this.holding
    this.holding = false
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

    if (this.phase === 'inhale') {
      if (this.holding) {
        this.progress += dt / INHALE_DUR
        this.ring = clamp(this.progress)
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
      this.ring = 0.94 + 0.04 * Math.sin(this.progress * Math.PI * 3)
      this.camBreath += (0.95 - this.camBreath) * Math.min(1, dt * 6)
      if (this.progress >= 1) {
        if (!this.holdResolved) {
          this.recordGrade('miss', 'MISSED CUE · tap on gold', ev)
        }
        this.beginExhale(ev)
      }
    } else if (this.phase === 'exhale') {
      this.progress += dt / EXHALE_DUR
      const ease = 1 - Math.pow(clamp(this.progress), 1.35)
      this.ring = clamp(ease)
      this.camBreath += (this.ring - this.camBreath) * Math.min(1, dt * 6)
      if (this.progress >= 1) {
        if (this.round >= this.totalRounds) {
          this.phase = 'done'
          this.doneTimer = 2.4
          const fact = MODE_FACTS[this.mode]
          ev.completed = {
            score: this.score,
            perfects: this.perfects,
            maxStreak: this.maxStreak,
            fact,
          }
          // Bonus calm burst on completing the full breathing set!
          ev.relief.shock += 0.22
          ev.relief.nausea += 0.14
          ev.relief.distress += 0.12
          ev.relief.clarity += 0.35
          ev.chime = { hz: PENTA[PENTA.length - 1], perfect: true, streak: Math.max(1, this.streak) }
        } else {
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
    let prompt = ''
    if (this.phase === 'inhale') {
      prompt = this.holding
        ? 'INHALE · Release inside the golden ring!'
        : 'INHALE · Hold SPACE (or click ring) to breathe in'
    } else if (this.phase === 'hold') {
      prompt = 'HOLD · Tap SPACE when the spark hits GOLD!'
    } else if (this.phase === 'exhale') {
      prompt = 'EXHALE · Let the warm steam roll out…'
    } else if (this.phase === 'done') {
      prompt = `FLOW COMPLETE · Score ${this.score} · Best streak ×${this.maxStreak}`
    }
    return {
      active: this.active,
      mode: this.mode,
      phase: this.phase,
      progress: clamp(this.progress),
      ring: clamp(this.ring),
      sweet: this.phase === 'hold' ? HOLD_SWEET : INHALE_SWEET,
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
        this.streak > 1 ? `PERFECT! ×${this.streak} FLOW` : 'PERFECT! ✨',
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
