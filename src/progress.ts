// Long-term adaptation: round detection, XP with diminishing returns,
// milestones and tolerant persistence. Pure (no DOM), see IDEAS.md A3.

export const PROGRESS_STORE = 'sauna-progress-v1'

export type ProgressSave = {
  v: 1
  heatXP: number
  coldXP: number
  rounds: number
  sessions: number
  bestSessionRounds: number
  iceDips: number
  totalSweatL: number
  longestPlungeS: number
  /** Game minutes spent in a hot room (air ≥ 50 °C). */
  saunaMinutes: number
  /** 'YYYY-MM-DD' local. */
  lastPlayedDay: string
  peakHeatXP: number
  peakColdXP: number
  /** Ids already celebrated, including first-time tips (`tip-*`). */
  milestones: string[]
  /** Adaptation after each of the last rounds, for the sparkline. */
  history: { h: number; c: number }[]
}

export const emptyProgress = (): ProgressSave => ({
  v: 1,
  heatXP: 0,
  coldXP: 0,
  rounds: 0,
  sessions: 0,
  bestSessionRounds: 0,
  iceDips: 0,
  totalSweatL: 0,
  longestPlungeS: 0,
  saunaMinutes: 0,
  lastPlayedDay: '',
  peakHeatXP: 0,
  peakColdXP: 0,
  milestones: [],
  history: [],
})

const num = (x: unknown, fallback = 0) =>
  typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : fallback

/** Accept any stored shape: v0 (no version), v1, or newer with extra fields. */
export function migrateProgress(x: any): ProgressSave {
  const p = emptyProgress()
  if (!x || typeof x !== 'object' || Array.isArray(x)) return p
  // v0 (an early prototype) stored `heat` / `cold` XP and `round` counts.
  const heat = x.heatXP ?? x.heat
  const cold = x.coldXP ?? x.cold
  p.heatXP = num(heat)
  p.coldXP = num(cold)
  p.rounds = Math.floor(num(x.rounds ?? x.round))
  p.sessions = Math.floor(num(x.sessions))
  p.bestSessionRounds = Math.floor(num(x.bestSessionRounds))
  p.iceDips = Math.floor(num(x.iceDips))
  p.totalSweatL = num(x.totalSweatL)
  p.longestPlungeS = num(x.longestPlungeS)
  p.saunaMinutes = num(x.saunaMinutes)
  p.lastPlayedDay =
    typeof x.lastPlayedDay === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x.lastPlayedDay)
      ? x.lastPlayedDay
      : ''
  p.peakHeatXP = Math.max(p.heatXP, num(x.peakHeatXP))
  p.peakColdXP = Math.max(p.coldXP, num(x.peakColdXP))
  if (Array.isArray(x.milestones))
    p.milestones = [
      ...new Set(x.milestones.filter((m: unknown) => typeof m === 'string')),
    ] as string[]
  if (Array.isArray(x.history))
    p.history = x.history
      .filter((e: any) => e && Number.isFinite(e.h) && Number.isFinite(e.c))
      .slice(-30)
      .map((e: any) => ({ h: clamp(e.h), c: clamp(e.c) }))
  return p
}

export function readProgress(raw: string | null | undefined): ProgressSave {
  if (!raw) return emptyProgress()
  try {
    return migrateProgress(JSON.parse(raw))
  } catch {
    return emptyProgress()
  }
}

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const smooth = (x: number) => {
  const a = clamp(x)
  return a * a * (3 - 2 * a)
}

/** Adaptation levels, 0..1, asymptotic in XP. */
export function levels(p: Pick<ProgressSave, 'heatXP' | 'coldXP'>) {
  return {
    heatA: 1 - Math.exp(-p.heatXP / 20),
    coldA: 1 - Math.exp(-p.coldXP / 16),
  }
}

/** Diminishing returns within one session: round k (0-based). */
export const roundMult = (k: number) =>
  [1, 1, 0.8, 0.6, 0.4][Math.max(0, Math.floor(k))] ?? 0.25

export type RoundResult = {
  qHeat: number
  qCold: number
  qRest: number
  heatDose: number
  coldDose: number
  corePeak: number
  glowPeak: number
  strainPeak: number
  /** Seconds (game) immersed in water ≤ 15 °C during the cooling phase. */
  plungeS: number
  /** Coldest water entered during the round, °C (1e9: none). */
  coldestWater: number
}

export function roundQuality(r: {
  heatDose: number
  coldDose: number
  corePeak: number
  limit: number
  glowPeak: number
  strainPeak: number
}) {
  return {
    qHeat:
      smooth((r.heatDose - 1.5) / 2.5) * (r.corePeak > r.limit + 0.8 ? 0.5 : 1),
    qCold: smooth((r.coldDose - 0.1) / 0.5) * (r.strainPeak > 0.6 ? 0.5 : 1),
    qRest: r.glowPeak > 0.3 ? 1.15 : 1,
  }
}

/** XP gained for a finished round. */
export function roundXP(
  r: Pick<RoundResult, 'qHeat' | 'qCold' | 'qRest'>,
  index: number,
  dayBonus: boolean,
  rate: number,
) {
  const k = roundMult(index) * (dayBonus ? 1.25 : 1) * rate
  return { heat: r.qHeat * r.qRest * k, cold: r.qCold * r.qRest * k }
}

/** Apply a finished round to the save. Returns the XP actually gained. */
export function applyRound(
  p: ProgressSave,
  r: RoundResult,
  index: number,
  dayBonus: boolean,
  rate: number,
  today: string,
) {
  const xp = roundXP(r, index, dayBonus, rate)
  p.heatXP += xp.heat
  p.coldXP += xp.cold
  p.peakHeatXP = Math.max(p.peakHeatXP, p.heatXP)
  p.peakColdXP = Math.max(p.peakColdXP, p.coldXP)
  p.rounds++
  if (index === 0) p.sessions++
  p.bestSessionRounds = Math.max(p.bestSessionRounds, index + 1)
  p.longestPlungeS = Math.max(p.longestPlungeS, r.plungeS)
  if (today) p.lastPlayedDay = today
  const l = levels(p)
  p.history = [...p.history, { h: l.heatA, c: l.coldA }].slice(-30)
  return xp
}

/** Days between two 'YYYY-MM-DD' strings (b − a), or 0 if unknown. */
export function daysBetween(a: string, b: string) {
  if (!a || !b) return 0
  const t = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10))
  const d = Math.round((t(b) - t(a)) / 86400000)
  return Number.isFinite(d) ? d : 0
}

/** Detraining: after 10 idle days XP × 0.985/day, never below 50 % of peak. */
export function detrain(p: ProgressSave, today: string) {
  const idle = daysBetween(p.lastPlayedDay, today) - 10
  if (idle <= 0) return false
  const f = Math.pow(0.985, idle)
  p.heatXP = Math.max(p.peakHeatXP * 0.5, Math.min(p.heatXP, p.heatXP * f))
  p.coldXP = Math.max(p.peakColdXP * 0.5, Math.min(p.coldXP, p.coldXP * f))
  return true
}

export const localDay = (d = new Date()) =>
  d.getFullYear() +
  '-' +
  String(d.getMonth() + 1).padStart(2, '0') +
  '-' +
  String(d.getDate()).padStart(2, '0')

export const milestoneList = [
  { id: 'first-round', label: 'First löyly round', test: (p: ProgressSave) => p.rounds >= 1 },
  { id: 'first-ice', label: 'First ice-hole dip', test: (p: ProgressSave) => p.iceDips >= 1 },
  { id: 'rounds-5', label: '5 rounds · Bench regular', test: (p: ProgressSave) => p.rounds >= 5 },
  { id: 'rounds-25', label: '25 rounds · Löyly-hardened', test: (p: ProgressSave) => p.rounds >= 25 },
  { id: 'heat-50', label: 'Heat 50 %', test: (p: ProgressSave) => levels(p).heatA >= 0.5 },
  { id: 'cold-50', label: 'Cold 50 %', test: (p: ProgressSave) => levels(p).coldA >= 0.5 },
  { id: 'rounds-100', label: '100 rounds · Sisu', test: (p: ProgressSave) => p.rounds >= 100 },
] as const

/** Newly reached milestones; marks them celebrated. */
export function claimMilestones(p: ProgressSave) {
  const fresh = milestoneList.filter(
    (m) => !p.milestones.includes(m.id) && m.test(p),
  )
  for (const m of fresh) p.milestones.push(m.id)
  return fresh.map((m) => m.label)
}

export function nextMilestone(p: ProgressSave) {
  return milestoneList.find((m) => !p.milestones.includes(m.id))?.label ?? ''
}

export type RoundPhase = 'Idle' | 'Heating' | 'HeatDone' | 'Cooling'

export type TrackerInput = {
  /** Game seconds. */
  dt: number
  indoors: boolean
  /** Air temperature of the room the player is in (°C), for "hot room" time. */
  air: number
  core: number
  skin: number
  /** "Ready to cool" core, °C. */
  limit: number
  warmth: number
  /** Skin rate, K per physiological minute. */
  dTs: number
  /** Water temperature when immersed, otherwise null. */
  water: number | null
  heatDose: number
  coldDose: number
  strain: number
  glow: number
}

/** Round tracker state: plain data so sessions can be cloned and saved. */
export type RoundTracker = {
  phase: RoundPhase
  /** Rounds completed this session. */
  done: number
  /** True once the first heat phase of the session finished (HUD meta). */
  warmedOnce: boolean
  stall: number
  doseStart: number
  corePeak: number
  glowPeak: number
  strainPeak: number
  coldPeak: number
  immersed: number
  plungeS: number
  coldSkin: number
  settle: number
  /** Coldest water entered this round, °C (1e9: none). */
  coldest: number
  limit: number
}

export const newTracker = (): RoundTracker => ({
  phase: 'Idle',
  done: 0,
  warmedOnce: false,
  stall: 0,
  doseStart: 0,
  corePeak: 0,
  glowPeak: 0,
  strainPeak: 0,
  coldPeak: 0,
  immersed: 0,
  plungeS: 0,
  coldSkin: 0,
  settle: 0,
  coldest: 1e9,
  limit: 38.2,
})

function begin(r: RoundTracker, i: TrackerInput) {
  Object.assign(r, newTracker(), {
    phase: 'Heating',
    done: r.done,
    warmedOnce: r.warmedOnce,
    doseStart: i.heatDose,
    corePeak: i.core,
    limit: i.limit,
  })
}

/**
 * Round state machine: Idle → Heating → HeatDone → Cooling → complete.
 * Heat-only or cold-only sequences never complete a round.
 */
export function updateTracker(r: RoundTracker, i: TrackerInput): RoundResult | null {
  const prev = r.phase
  r.corePeak = Math.max(r.corePeak, i.core)
  r.glowPeak = Math.max(r.glowPeak, i.glow)
  r.strainPeak = Math.max(r.strainPeak, i.strain)
  if (i.water !== null) r.coldest = Math.min(r.coldest, i.water)
  let result: RoundResult | null = null
  switch (r.phase) {
    case 'Idle':
      if (i.indoors && i.core >= 37.3) begin(r, i)
      break
    case 'Heating':
      r.limit = i.limit
      if (!i.indoors && i.core < 37.3) r.phase = 'Idle'
      else if (i.core >= i.limit - 0.4) {
        r.phase = 'HeatDone'
        r.warmedOnce = true
      }
      break
    case 'HeatDone': {
      if (i.indoors) break
      const coldWater = i.water !== null && i.water <= 15
      r.immersed = coldWater ? r.immersed + i.dt : 0
      r.coldSkin = i.skin <= 25 ? r.coldSkin + i.dt : 0
      if (r.immersed >= 5 || r.coldSkin >= 20) {
        r.phase = 'Cooling'
        r.plungeS = r.immersed
      }
      break
    }
    case 'Cooling': {
      r.coldPeak = Math.max(r.coldPeak, i.coldDose)
      if (i.water !== null && i.water <= 15) r.plungeS += i.dt
      const settled =
        i.skin >= 30 && i.warmth >= 0.45 && Math.abs(i.dTs) < 0.3 && i.water === null
      r.settle = settled ? r.settle + i.dt : 0
      if (r.settle >= 10 || i.indoors) {
        const heatDose = i.heatDose - r.doseStart
        const q = roundQuality({
          heatDose,
          coldDose: r.coldPeak,
          corePeak: r.corePeak,
          limit: r.limit,
          glowPeak: r.glowPeak,
          strainPeak: r.strainPeak,
        })
        result = {
          ...q,
          heatDose,
          coldDose: r.coldPeak,
          corePeak: r.corePeak,
          glowPeak: r.glowPeak,
          strainPeak: r.strainPeak,
          plungeS: r.plungeS,
          coldestWater: r.coldest,
        }
        r.done++
        r.phase = 'Idle'
        // Walking straight back into the heat starts the next round.
        if (i.indoors && i.core >= 37.3) begin(r, i)
      }
      break
    }
  }
  if (r.phase === 'HeatDone' || r.phase === 'Cooling') {
    r.stall = r.phase === prev ? r.stall + i.dt : 0
    if (r.stall > 300) r.phase = 'Idle'
  } else r.stall = 0
  return result
}
