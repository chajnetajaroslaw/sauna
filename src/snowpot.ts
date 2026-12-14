import { add, ingredient, take, total, type Mix } from './infusions.ts'

/** Volumes are ml of water equivalent. Steam leaves with its share of the blend. */
export class SnowPot {
  readonly capacity = 600
  snow = 0
  water = 0
  temp = 0
  mix: Mix = {}
  location: 'porch' | 'held' | 'stove' = 'porch'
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
  infuse(id: string, amount: number) {
    if (!this.volume || amount <= 0 || (id !== 'beer' && ingredient(id)?.kind !== 'oil'))
      return false
    const n = Math.min(amount, 9 - total(this.mix))
    if (n <= 0) return false
    this.mix[id] = (this.mix[id] || 0) + n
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
