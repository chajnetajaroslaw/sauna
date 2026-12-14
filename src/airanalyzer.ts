// Pure air telemetry & prediction engine for the DEV panel Air Analyzer.
// No Babylon or DOM dependencies so Node tests can verify every calculation.
import {
  airDecayRate,
  describe,
  exposureOf,
  fogParams,
  ingredient,
  OIL_SCORCH_TEMP,
  profile,
  type Family,
  type Profile,
} from './infusions.ts'
import { clamp, sky, type Config, type Sauna } from './model.ts'
import { SENS, type SickSystem } from './sickness.ts'

export type AirGradeTone = 'good' | 'info' | 'warn' | 'danger'

export type AromaEntry = {
  id: string
  name: string
  family: Family | 'unknown'
  amount: number
  exposure: number
  overdose: number
  valence: number
  irritant: number
  nauseant: number
  lift: number
  aerosol: boolean
  /** Seconds until this ingredient drops to half concentration at current ventilation. */
  halfLifeSec: number
  /** True when the player currently ignores this aroma due to immunity toggles. */
  ignored: boolean
}

export type PredictionItem = {
  id: 'nausea' | 'oxygen' | 'fire' | 'stove'
  label: string
  value: string
  detail: string
  tone: AirGradeTone
}

export type AirSnapshot = {
  quality: number
  grade: string
  tone: AirGradeTone
  outdoors: boolean
  headY: number
  climate: {
    air: number
    wall: number
    stones: number
    stoneMin: number
    stoneMax: number
    outdoor: number
    humidity: number
    vapour: number
    ceilingSteam: number
    mist: number
    smoke: number
    indoorStain: number
    vent: number
    draft: number
    doorOpen: boolean
    swirl: number
    breeze: number
    decayRate: number
    oxygen: number
    oxygenRate: number
    oxygenEq: number
    distress: number
    fire: number
    fireUnsafe: boolean
  }
  aromaProfile: Profile
  fog: { tintAmt: number; absorbAmt: number }
  bucketDesc: string
  aromas: AromaEntry[]
  sickness: {
    mode: number
    sens: number
    nausea: number
    irritation: number
    gag: number
    immunity: number
    cooldown: number
    cause: string
    immuneSmoke: boolean
    immuneAir: boolean
    riseRate: number
    recoverRate: number
    netNauseaRate: number
    irrRiseRate: number
    irrRecoverRate: number
    netIrrRate: number
    sources: {
      smell: number
      smoke: number
      food: number
      drink: number
      heat: number
    }
  }
  predictions: PredictionItem[]
}

export function formatEta(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '—'
  if (sec < 1) return '<1 s'
  if (sec < 90) return Math.round(sec) + ' s'
  const m = Math.floor(sec / 60)
  const s = Math.round(sec % 60)
  return s ? `${m}m ${s}s` : `${m}m`
}

export function analyzeAir(
  c: Config,
  s: Sauna,
  sick: SickSystem,
  headY = 1.55,
  holdDanger = 0,
): AirSnapshot {
  const { outdoor } = sky(c)
  const decayRate = airDecayRate(c.vent, s.doorOpen)
  const exp = s.outdoors ? {} : exposureOf(s.aromas, headY)
  const noSmoke = c.immuneSmoke || c.immuneAir

  // Per-stone grid min/max temperatures for diagnosing hot/cold spots.
  let stoneMin = s.stones
  let stoneMax = s.stones
  const cellCount = s.grid.mask.length
  if (cellCount > 0) {
    let minT = Infinity
    let maxT = -Infinity
    for (let i = 0; i < cellCount; i++) {
      if (!s.grid.mask[i]) continue
      const t = s.grid.cellTemp(i, s.stones)
      if (t < minT) minT = t
      if (t > maxT) maxT = t
    }
    if (Number.isFinite(minT)) {
      stoneMin = minT
      stoneMax = maxT
    }
  }

  // Oxygen dynamics matching Sauna.surroundings().
  const fresh = s.doorOpen ? 1 : c.vent
  const stale = clamp((s.air - 74) / 10) * clamp(1 - fresh * 5)
  const kO2 = 0.006 + 0.36 * fresh
  const oxygenRate = c.airRisk ? (1 - s.oxygen) * kO2 - stale * 0.033 : 0
  const oxygenEq = c.airRisk ? clamp(1 - (stale * 0.033) / kO2) : 1
  const fireUnsafe = s.fireboxHazard

  // Aroma & gas breakdown.
  const aromas: AromaEntry[] = Object.entries(s.aromas)
    .filter(([, n]) => n > 0.001)
    .sort((a, b) => b[1] - a[1])
    .map(([id, amount]) => {
      const ing = ingredient(id)
      const e = exp[id] ?? 0
      const pungency = ing?.pungency ?? 1
      const effDecay = decayRate * (ing?.decay ?? 1)
      return {
        id,
        name: ing?.name ?? id,
        family: ing?.family ?? 'unknown',
        amount,
        exposure: e,
        overdose: Math.max(0, e / pungency - 1),
        valence: ing?.valence ?? 0,
        irritant: ing?.irritant ?? 0,
        nauseant: ing?.nauseant ?? 0,
        lift: ing?.lift ?? 0.5,
        aerosol: ing?.aerosol ?? false,
        halfLifeSec: effDecay > 1e-6 ? Math.LN2 / effDecay : Infinity,
        ignored: c.immuneAir || (noSmoke && id === 'smoke'),
      }
    })

  const aromaProfile = profile(s.aromas)
  const fp = fogParams(s.aromas, s.scent)

  // Sickness rates mirroring SickSystem.step().
  const sens = SENS[c.sicknessSens] ?? 1
  const inp = sick.inputs(c, s, {
    headY,
    outdoors: s.outdoors,
    holdDanger,
    diving: s.diving,
  })
  const doorOrVent = s.doorOpen || c.vent > 0.7
  const rawSources = {
    smell: 0.2 * Math.pow(inp.U, 1.15),
    smoke: 0.1 * inp.smoke,
    food: 0.07 * inp.F,
    drink: 0.05 * inp.A * (1 + inp.H),
    heat: 0.02 * inp.H,
  }
  const badAir = s.outdoors || c.immuneAir ? 0 : inp.U + 0.9 * inp.smoke
  const toxic = clamp((badAir - 1.05) / 0.85)
  const immMult = sick.immunity > 0 ? 0.3 + 0.55 * toxic : 1
  const riseRate =
    c.sicknessMode > 0
      ? sens *
        immMult *
        (rawSources.smell +
          rawSources.smoke +
          rawSources.food +
          rawSources.drink +
          rawSources.heat)
      : 0
  const recoverRate =
    c.sicknessMode > 0
      ? 0.03 +
        0.05 * Number(s.outdoors) +
        0.06 * Number(doorOrVent) +
        0.05 * Number(s.kneeling || s.lowSeat)
      : 0
  const netNauseaRate = riseRate - recoverRate

  const irrFresh = s.doorOpen ? 1 : c.vent * 0.6
  const irrRiseRate = c.sicknessMode > 0 ? sens * 0.35 * inp.I : 0
  const irrRecoverRate =
    c.sicknessMode > 0 ? 0.12 + 0.1 * Number(s.outdoors) + 0.1 * irrFresh : 0
  const netIrrRate = irrRiseRate - irrRecoverRate

  // Overall Cabin Air Quality index (0..100).
  const foulPenalty = aromas.reduce(
    (sum, a) => sum + a.amount * (Math.max(0, -a.valence) * 36 + a.overdose * 22),
    0,
  )
  const smokePenalty = Math.min(1, s.smoke) * 34
  const o2Penalty = (1 - s.oxygen) * 65
  const firePenalty = s.fire * 70
  const quality = Math.round(
    clamp((100 - foulPenalty - smokePenalty - o2Penalty - firePenalty) / 100) * 100,
  )
  let grade = 'Fresh'
  let tone: AirGradeTone = 'good'
  if (quality < 25) {
    grade = 'Toxic'
    tone = 'danger'
  } else if (quality < 50) {
    grade = 'Harsh'
    tone = 'danger'
  } else if (quality < 72) {
    grade = 'Heavy'
    tone = 'warn'
  } else if (aromas.length > 0 && aromaProfile.valence >= 0.15) {
    grade = 'Aromatic'
    tone = 'info'
  }

  // Predictions.
  const predictions: PredictionItem[] = []

  // 1. Nausea / Vomit prediction
  if (c.sicknessMode === 0) {
    predictions.push({
      id: 'nausea',
      label: 'Stomach',
      value: 'Sickness off',
      detail: c.manualVomit ? 'Manual puke (K) active' : 'Puking disabled',
      tone: 'info',
    })
  } else if (netNauseaRate > 0.0008) {
    const target =
      sick.nausea < 0.3 ? 0.3 : sick.nausea < 0.6 ? 0.6 : c.sicknessMode >= 2 ? 0.85 : 1
    const targetName =
      target === 0.3
        ? 'Queasy'
        : target === 0.6
          ? 'Gagging'
          : c.sicknessMode >= 2
            ? 'Auto-vomit'
            : 'Max nausea'
    const eta = Math.max(0, (target - sick.nausea) / netNauseaRate)
    const parts: string[] = [`+${(netNauseaRate * 100).toFixed(1)}%/s`]
    if (c.sicknessMode >= 2 && sick.nausea < 0.85) {
      parts.push(`vomit ~${formatEta((0.85 - sick.nausea) / netNauseaRate)}`)
    } else if (c.sicknessMode < 2) {
      parts.push('auto-vomit off')
    }
    predictions.push({
      id: 'nausea',
      label: targetName,
      value: eta <= 0.5 ? 'Now' : '~' + formatEta(eta),
      detail: parts.join(' · '),
      tone: target >= 0.85 || eta < 12 ? 'danger' : 'warn',
    })
  } else if (sick.nausea > 0.01 && netNauseaRate < -0.0005) {
    const eta = sick.nausea / -netNauseaRate
    predictions.push({
      id: 'nausea',
      label: 'Nausea clearing',
      value: '~' + formatEta(eta),
      detail: `${(netNauseaRate * 100).toFixed(1)}%/s recovery`,
      tone: 'good',
    })
  } else {
    predictions.push({
      id: 'nausea',
      label: 'Stomach',
      value: 'Calm',
      detail:
        c.immuneAir
          ? 'Immune to bad air'
          : c.immuneSmoke
            ? 'Immune to smoke'
            : 'Air balanced',
      tone: 'good',
    })
  }

  // 2. Oxygen / Stale air prediction
  if (!c.airRisk) {
    predictions.push({
      id: 'oxygen',
      label: 'Oxygen',
      value: '100% (Safe)',
      detail: 'Stale air hazard disabled',
      tone: 'good',
    })
  } else if (c.immuneAir) {
    predictions.push({
      id: 'oxygen',
      label: 'Oxygen',
      value: `${Math.round(s.oxygen * 100)}% (Immune)`,
      detail: `Eq ${Math.round(oxygenEq * 100)}% · distress ignored`,
      tone: 'info',
    })
  } else if (oxygenRate < -0.0003) {
    // Distress starts at O2 < 0.81; suffocation threshold is distress > 0.93 => O2 ~ 0.072.
    const nextTarget = s.oxygen > 0.81 ? 0.81 : 0.072
    const nextName = s.oxygen > 0.81 ? 'Stale air' : 'Suffocation'
    const eta = Math.max(0, (s.oxygen - nextTarget) / -oxygenRate)
    predictions.push({
      id: 'oxygen',
      label: nextName,
      value: '~' + formatEta(eta),
      detail: `O₂ ${(oxygenRate * 100).toFixed(2)}%/s → eq ${Math.round(oxygenEq * 100)}%`,
      tone: nextName === 'Suffocation' || eta < 25 ? 'danger' : 'warn',
    })
  } else if (s.oxygen < 0.98 && oxygenRate > 0.0003) {
    const eta = (0.99 - s.oxygen) / oxygenRate
    predictions.push({
      id: 'oxygen',
      label: 'Air refreshing',
      value: '~' + formatEta(eta),
      detail: `O₂ +${(oxygenRate * 100).toFixed(2)}%/s`,
      tone: 'good',
    })
  } else {
    predictions.push({
      id: 'oxygen',
      label: 'Oxygen',
      value: `${Math.round(s.oxygen * 100)}%`,
      detail: `Eq ${Math.round(oxygenEq * 100)}% · steady`,
      tone: s.oxygen < 0.65 ? 'warn' : 'good',
    })
  }

  // 3. Fire hazard prediction
  if (c.fireRisk && (fireUnsafe || s.fire > 0.02)) {
    if (fireUnsafe) {
      const rate = s.fireboxRiskRate(c)
      const grace =
        s.fireboxFlare < 1 && rate > 0 ? (1 - s.fireboxFlare) / rate : 0
      const eta = grace + Math.max(0, (0.82 - s.fire) / 0.047)
      predictions.push({
        id: 'fire',
        label: 'Cabin fire',
        value: s.fire >= 0.82 ? 'CRITICAL' : '~' + formatEta(eta),
        detail:
          grace > 0.4
            ? `Sparks in ~${formatEta(grace)} · close hatch or air intake`
            : 'Open firebox sparks · close hatch!',
        tone: 'danger',
      })
    } else {
      const eta = s.fire / 0.13
      predictions.push({
        id: 'fire',
        label: 'Sparks dying',
        value: '~' + formatEta(eta),
        detail: 'Hatch closed · fire subsiding',
        tone: 'warn',
      })
    }
  } else {
    predictions.push({
      id: 'fire',
      label: 'Fire safety',
      value: c.fireRisk ? 'Contained' : 'Off',
      detail: c.fireRisk ? 'Close stove hatch when hot' : 'Fire hazard disabled',
      tone: 'good',
    })
  }

  // 4. Stove & Löyly prediction
  const burnRem = s.lit ? s.burnSeconds(c.draft) : 0
  const stoveDetail =
    s.stones > OIL_SCORCH_TEMP
      ? `Stones ${Math.round(s.stones)}°C · oils scorch >${OIL_SCORCH_TEMP}°C`
      : s.stones >= 100
        ? `Stones ${Math.round(s.stones)}°C · ready for löyly`
        : `Stones ${Math.round(s.stones)}°C · warming up`
  predictions.push({
    id: 'stove',
    label: s.lit ? 'Fuel burn' : 'Stove',
    value: s.lit ? formatEta(burnRem) : s.fireState,
    detail: stoveDetail,
    tone: s.stones > OIL_SCORCH_TEMP ? 'warn' : s.lit && burnRem < 25 ? 'warn' : 'info',
  })

  return {
    quality,
    grade,
    tone,
    outdoors: s.outdoors,
    headY,
    climate: {
      air: s.air,
      wall: s.wall,
      stones: s.stones,
      stoneMin,
      stoneMax,
      outdoor,
      humidity: s.humidity,
      vapour: s.vapour,
      ceilingSteam: s.ceilingSteam,
      mist: s.mist,
      smoke: s.smoke,
      indoorStain: s.indoorStain,
      vent: c.vent,
      draft: c.draft,
      doorOpen: s.doorOpen,
      swirl: s.swirl,
      breeze: s.breeze,
      decayRate,
      oxygen: s.oxygen,
      oxygenRate,
      oxygenEq,
      distress: s.distress,
      fire: s.fire,
      fireUnsafe,
    },
    aromaProfile,
    fog: { tintAmt: fp.tintAmt, absorbAmt: fp.absorbAmt },
    bucketDesc: describe(s.bucketMix, true) || 'Plain water',
    aromas,
    sickness: {
      mode: c.sicknessMode,
      sens,
      nausea: sick.nausea,
      irritation: sick.irritation,
      gag: sick.gag,
      immunity: sick.immunity,
      cooldown: sick.vomitCooldown,
      cause: sick.cause,
      immuneSmoke: c.immuneSmoke,
      immuneAir: c.immuneAir,
      riseRate,
      recoverRate,
      netNauseaRate,
      irrRiseRate,
      irrRecoverRate,
      netIrrRate,
      sources: rawSources,
    },
    predictions,
  }
}
