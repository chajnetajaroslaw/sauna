export const foods = ['steak', 'sausage'] as const
export type Food = (typeof foods)[number]
export const portions = { steak: 5, sausage: 4 }
export const charAt = 2.05
export const flipTime = 0.62

export class Meal {
  kind: Food
  bites: number
  heat = [0, 0]
  down = 0
  flight = 0
  flipping = false
  /** Prep count (0..3): tenderize & season strikes for steak, diagonal score cuts for sausage. */
  cuts = 0
  constructor(kind: Food) {
    this.kind = kind
    this.bites = portions[kind]
  }
  get state() {
    if (Math.max(...this.heat) >= charAt) return 'Burnt'
    if (Math.min(...this.heat) >= 1) return 'Ready'
    return Math.max(...this.heat) > 0.05 ? 'Undercooked' : 'Raw'
  }
  get doneness() {
    const lo = Math.min(...this.heat)
    const hi = Math.max(...this.heat)
    if (hi >= charAt) return 'Burnt'
    if (this.kind === 'steak') {
      if (lo >= 1.55) return 'Well-done'
      if (lo >= 1.2) return 'Medium'
      if (lo >= 1) return 'Medium-rare'
      if (hi > 0.5) return 'Rare'
      return hi > 0.05 ? 'Warming' : 'Raw'
    }
    if (lo >= 1.45) return 'Crisp snap'
    if (lo >= 1) return 'Golden'
    return hi > 0.05 ? 'Sizzling' : 'Raw'
  }
  get side() {
    const heat = this.heat[this.down]
    return heat >= charAt
      ? 'charred'
      : heat >= 1.72
        ? 'flip now!'
        : heat >= 1.2
          ? 'rich crust'
          : heat >= 1
            ? 'seared'
            : Math.floor(100 * heat) + '%'
  }
  flip() {
    if (this.flight > 0) return false
    this.flipping = true
    this.flight = flipTime
    return true
  }
  cook(dt: number, power = 1) {
    if (this.flight > 0) {
      const elapsed = Math.min(dt, this.flight)
      this.flight -= elapsed
      dt -= elapsed
      if (this.flight) return
      if (this.flipping) this.down = 1 - this.down
      this.flipping = false
    }
    const i = this.down
    // Realistic, relaxed sauna grilling pace (~14-18s/side for steak, ~10-13s/side for sausage).
    const base = this.kind === 'steak' ? 21 : 15
    const prepBonus = 1 + 0.085 * this.cuts
    this.heat[i] = Math.min(
      2.4,
      this.heat[i] + (dt * power * prepBonus) / base,
    )
  }
}

export class Prep {
  meal: Meal
  elapsed = 0
  stroke = 1
  streak = 0
  missed = false
  /** Spring wobble impulse after a strike or miss. */
  impact = 0
  missDir = 1
  constructor(kind: Food) {
    this.meal = new Meal(kind)
  }
  get mode(): 'tenderize' | 'score' {
    return this.meal.kind === 'steak' ? 'tenderize' : 'score'
  }
  get aim() {
    const speed = this.mode === 'tenderize' ? 3.55 : 3.25
    return 0.5 - 0.46 * Math.cos(this.elapsed * speed)
  }
  get mark() {
    if (this.mode === 'tenderize') {
      // Three lively tenderizing spots across the ribeye eye, center & cap.
      return [0.32, 0.54, 0.72][this.meal.cuts] ?? 0.5
    }
    return 0.25 + this.meal.cuts * 0.25
  }
  step(dt: number) {
    this.stroke += dt
    this.impact = Math.max(0, this.impact - dt * 2.8)
    if (this.stroke > 0.34)
      this.elapsed += dt * (1 + 0.13 * this.streak)
  }
  cut() {
    if (this.stroke < 0.34 || this.meal.cuts >= 3) return
    this.stroke = 0
    this.impact = 1
    this.missed = Math.abs(this.aim - this.mark) > 0.105
    if (this.missed) {
      this.streak = 0
      this.missDir = this.aim < this.mark ? -1 : 1
    } else {
      this.streak++
      this.meal.cuts++
    }
    return !this.missed
  }
}
