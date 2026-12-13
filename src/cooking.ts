export const foods = ['steak', 'sausage'] as const
export type Food = (typeof foods)[number]
export const portions = { steak: 5, sausage: 4 }
export const charAt = 1.95
export const flipTime = 0.53
export class Meal {
  kind: Food
  bites: number
  heat = [0, 0]
  down = 0
  flight = 0
  flipping = false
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
  get side() {
    const heat = this.heat[this.down]
    return heat >= charAt
      ? 'charred'
      : heat >= 1.6
        ? 'turn now!'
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
    this.heat[i] = Math.min(
      2.4,
      this.heat[i] +
        (dt * power * (1 + 0.09 * this.cuts)) /
          (this.kind === 'steak' ? 8 : 5.5),
    )
  }
}

export class Prep {
  meal: Meal
  elapsed = 0
  stroke = 1
  streak = 0
  missed = false
  constructor(kind: Food) {
    this.meal = new Meal(kind)
  }
  get aim() {
    return 0.5 - 0.47 * Math.cos(this.elapsed * 3.2)
  }
  get mark() {
    return 0.25 + this.meal.cuts * 0.25
  }
  step(dt: number) {
    this.stroke += dt
    if (this.stroke > 0.34) this.elapsed += dt * (1 + 0.12 * this.streak)
  }
  cut() {
    if (this.stroke < 0.34 || this.meal.cuts >= 3) return
    this.stroke = 0
    this.missed = Math.abs(this.aim - this.mark) > 0.105
    if (this.missed) this.streak = 0
    else {
      this.streak++
      this.meal.cuts++
    }
    return !this.missed
  }
}
