import { add, ingredient, take, total, type Mix } from './infusions.ts'

export const ballSize = 150
export const placementTime = 0.32
// Clear of the grate, chimney and the two simmering pots.
export const ballSpots = [
  { x: 0.19, z: -0.22 },
  { x: 0.33, z: -0.09 },
  { x: 0.14, z: -0.035 },
  { x: 0.365, z: -0.27 },
]
type Snowball = { amount: number; mix: Mix }
type PlacedBall = Snowball & { flight: number; melting: boolean }

/** Volumes are ml of water equivalent. Steam leaves with its share of the blend. */
export class SnowPot {
  readonly capacity = 600
  snow = 0
  water = 0
  temp = 0
  mix: Mix = {}
  location: 'porch' | 'held' | 'floor' | 'stove' = 'porch'
  heldBall?: Snowball
  readonly balls: (PlacedBall | undefined)[] = ballSpots.map(() => undefined)
  pack() {
    if (this.location !== 'floor' || !this.snow || this.heldBall) return false
    const amount = Math.min(ballSize, this.snow)
    this.heldBall = { amount, mix: take(this.mix, amount / this.volume) }
    this.snow -= amount
    return true
  }
  unpack() {
    if (!this.heldBall) return
    this.snow += this.heldBall.amount
    add(this.mix, this.heldBall.mix)
    this.heldBall = undefined
  }
  placeBall() {
    const slot = this.balls.indexOf(undefined)
    if (!this.heldBall || slot < 0) return -1
    this.balls[slot] = { ...this.heldBall, flight: placementTime, melting: false }
    this.heldBall = undefined
    return slot
  }
  /** Melt and flash small amounts together. Cold stones hold the snow until hot.
   * The ice buffers the blend, so it never enters the ladle's scorch calculation. */
  steamBalls(dt: number, stones: number, aromas: Mix) {
    const rate = Math.min(42, (stones - 100) * 0.3)
    let amount = 0, x = 0, z = 0
    let hiss: { x: number; z: number; mix: Mix; amount: number } | undefined
    if (dt > 0) {
      for (let i = 0; i < this.balls.length; i++) {
        const ball = this.balls[i]
        if (!ball) continue
        const contact = dt - ball.flight
        ball.flight = Math.max(0, -contact)
        if (rate <= 0 || contact <= 0) continue
        if (!ball.melting) {
          ball.melting = true
          hiss = { ...ballSpots[i], mix: { ...ball.mix }, amount: ball.amount }
        }
        const ml = Math.min(ball.amount, rate * contact)
        add(aromas, take(ball.mix, ml / ball.amount))
        ball.amount -= ml
        if (!ball.amount) this.balls[i] = undefined
        amount += ml
        x += ballSpots[i].x * ml
        z += ballSpots[i].z * ml
      }
    }
    return { amount, x, z, hiss }
  }
  get volume() {
    return this.snow + this.water
  }
  get full() {
    return this.volume >= this.capacity - 0.001
  }
  get stage() {
    if (!this.volume) return 'Empty'
    if (this.snow) return this.location === 'stove' ? 'Melting snow' : 'Snow'
    return this.temp >= 99.9 ? 'Boiling' : 'Water'
  }
  collect(ml: number) {
    if (this.location !== 'held' || this.water || ml <= 0) return 0
    const n = Math.min(ml, this.capacity - this.snow)
    this.snow += n
    return n
  }
  /** Infuse snow scooped over an outdoor yellow-snow patch. */
  infuseSnowPee(ml: number, intensity: number) {
    if (!this.volume || ml <= 0 || intensity <= 0.03) return false
    const strength = Math.min(1, intensity)
    const addAmt = (ml / ballSize) * strength * 0.9
    const room = Math.max(0, 12 - total(this.mix))
    const n = Math.min(addAmt, room)
    if (n <= 0) return false
    this.mix.pee = (this.mix.pee || 0) + n
    return true
  }
  /** Pee landing directly in the snow bucket: soaks snow for yellow snowballs or fills warm pee water. */
  pee(amount: number) {
    if (amount <= 0) return false
    if (this.snow > 0) {
      if (this.water > 0) {
        const added = Math.min(Math.max(0, this.capacity - this.volume), amount * 110)
        if (added > 0) {
          this.temp = (this.water * this.temp + added * 36) / (this.water + added)
          this.water += added
        }
      }
    } else {
      const added = Math.min(Math.max(0, this.capacity - this.water), amount * 130)
      if (added > 0) {
        this.temp = (this.water * this.temp + added * 36) / (this.water + added)
        this.water += added
      }
    }
    if (!this.volume) return false
    const room = Math.max(0, 12 - total(this.mix))
    const n = Math.min(amount * 2.2, room)
    if (n > 0) this.mix.pee = (this.mix.pee || 0) + n
    return true
  }
  infuse(id: string, amount: number) {
    if (!this.volume || amount <= 0 || (id !== 'beer' && ingredient(id)?.kind !== 'oil'))
      return false
    const cap = 24
    const cur = total(this.mix)
    const addAmt = Math.min(amount, cap)
    if (cur + addAmt > cap && cur > 0) {
      const scale = Math.max(0, cap - addAmt) / cur
      for (const k of Object.keys(this.mix)) this.mix[k] *= scale
    }
    this.mix[id] = (this.mix[id] || 0) + addAmt
    return true
  }
  draw(ml: number) {
    const amount = Math.min(this.water, Math.max(0, ml))
    const mix = amount ? take(this.mix, amount / this.volume) : {}
    this.water -= amount
    if (!this.volume) this.temp = 0
    return { amount, mix }
  }
  /** Game heat in J. Pay the latent heat of fusion before heating the meltwater,
   * then spend only surplus energy on evaporation. Never scorch the pot blend. */
  step(dt: number, stones: number, air: number, aromas: Mix) {
    if (dt <= 0 || !this.volume) return 0
    if (this.location !== 'stove') {
      if (!this.snow)
        this.temp += (Math.max(0, Math.min(95, air)) - this.temp) * (1 - Math.exp(-dt / 90))
      return 0
    }
    let energy = Math.max(0, Math.min(18000, (stones - this.temp) * 112)) * dt
    const melt = Math.min(this.snow, energy / 334)
    this.snow -= melt
    this.water += melt
    energy -= melt * 334
    if (this.snow || !this.water) return 0
    const warm = Math.min(energy, (100 - this.temp) * 4.18 * this.water)
    this.temp = Math.min(100, this.temp + warm / (4.18 * this.water))
    const boil = Math.min(this.water, Math.max(0, energy - warm) / 2256)
    if (boil > 0) {
      const { mix } = this.draw(boil)
      add(aromas, mix, 0.55)
    }
    return boil
  }
}
